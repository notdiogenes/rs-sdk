//! Revision 289 game framing. Each login owns two ISAAC streams.
use num_bigint::BigUint;
use std::collections::VecDeque;
use std::net::{Shutdown, TcpStream, ToSocketAddrs};
use std::os::fd::{AsRawFd, RawFd};
use std::sync::Mutex;
use std::time::Duration;
use std::time::Instant;
use tungstenite::client::IntoClientRequest;
use tungstenite::http::header::{HeaderValue, SEC_WEBSOCKET_PROTOCOL};
use tungstenite::stream::MaybeTlsStream;
use tungstenite::{Message, WebSocket};

mod sizes {
    include!("wire_sizes.rs");
}
const GOLD: u32 = 0x9e3779b9;

pub struct Isaac {
    memory: [u32; 256],
    results: [u32; 256],
    a: u32,
    b: u32,
    c: u32,
    remaining: usize,
}
fn mix(words: [u32; 8]) -> [u32; 8] {
    let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = words;
    a ^= b << 11;
    d = d.wrapping_add(a);
    b = b.wrapping_add(c);
    b ^= c >> 2;
    e = e.wrapping_add(b);
    c = c.wrapping_add(d);
    c ^= d << 8;
    f = f.wrapping_add(c);
    d = d.wrapping_add(e);
    d ^= e >> 16;
    g = g.wrapping_add(d);
    e = e.wrapping_add(f);
    e ^= f << 10;
    h = h.wrapping_add(e);
    f = f.wrapping_add(g);
    f ^= g >> 4;
    a = a.wrapping_add(f);
    g = g.wrapping_add(h);
    g ^= h << 8;
    b = b.wrapping_add(g);
    h = h.wrapping_add(a);
    h ^= a >> 9;
    c = c.wrapping_add(h);
    a = a.wrapping_add(b);
    [a, b, c, d, e, f, g, h]
}
impl Isaac {
    pub fn new(seed: [u32; 4]) -> Self {
        let mut out = Self {
            memory: [0; 256],
            results: [0; 256],
            a: 0,
            b: 0,
            c: 0,
            remaining: 0,
        };
        out.results[..4].copy_from_slice(&seed);
        let mut state = [GOLD; 8];
        for _ in 0..4 {
            state = mix(state);
        }
        for pass in 0..2 {
            for offset in (0..256).step_by(8) {
                for (i, w) in state.iter_mut().enumerate() {
                    let other = if pass == 0 {
                        out.results[offset + i]
                    } else {
                        out.memory[offset + i]
                    };
                    *w = w.wrapping_add(other);
                }
                state = mix(state);
                out.memory[offset..offset + 8].copy_from_slice(&state);
            }
        }
        out.refill();
        out
    }
    fn refill(&mut self) {
        self.c = self.c.wrapping_add(1);
        self.b = self.b.wrapping_add(self.c);
        for i in 0..256 {
            let x = self.memory[i];
            self.a ^= match i % 4 {
                0 => self.a << 13,
                1 => self.a >> 6,
                2 => self.a << 2,
                _ => self.a >> 16,
            };
            self.a = self.a.wrapping_add(self.memory[(i + 128) & 255]);
            let y = self.memory[((x >> 2) & 255) as usize]
                .wrapping_add(self.a)
                .wrapping_add(self.b);
            self.memory[i] = y;
            self.b = self.memory[((y >> 10) & 255) as usize].wrapping_add(x);
            self.results[i] = self.b;
        }
        self.remaining = 256;
    }
    pub fn next_u32(&mut self) -> u32 {
        if self.remaining == 0 {
            self.refill();
        }
        self.remaining -= 1;
        self.results[self.remaining]
    }
}

pub fn login_hello(username: &str) -> [u8; 2] {
    let mut value = 0u64;
    for c in username.encode_utf16().take(12) {
        let delta = match c {
            65..=90 => c - 64,
            97..=122 => c - 96,
            48..=57 => c - 21,
            _ => 0,
        };
        value = value * 37 + u64::from(delta);
    }
    while value > 0 && value.is_multiple_of(37) {
        value /= 37;
    }
    [14, ((value >> 16) & 31) as u8]
}
pub fn login_request(
    username: &str,
    password: &str,
    seed: [u32; 4],
    checksums: [u32; 9],
    modulus: &str,
    exponent: &str,
) -> Result<Vec<u8>, String> {
    if !(1..=12).contains(&username.encode_utf16().count())
        || !(1..=20).contains(&password.encode_utf16().count())
    {
        return Err("invalid login name or password length".into());
    }
    let mut plain = vec![10];
    for n in seed {
        plain.extend(n.to_be_bytes());
    }
    plain.extend(1337u32.to_be_bytes());
    for s in [username, password] {
        plain.extend(s.encode_utf16().map(|c| c as u8));
        plain.push(10);
    }
    let parse = |s: &str| {
        BigUint::parse_bytes(s.as_bytes(), 10)
            .filter(|n| n.bits() > 0)
            .ok_or_else(|| "invalid local RSA parameter".to_owned())
    };
    let n = parse(modulus)?;
    let e = parse(exponent)?;
    if BigUint::from_bytes_be(&plain) >= n {
        return Err("login block does not fit RSA modulus".into());
    }
    let mut cipher = BigUint::from_bytes_be(&plain).modpow(&e, &n).to_bytes_be();
    if cipher.is_empty() || cipher[0] & 128 != 0 {
        cipher.insert(0, 0);
    }
    let mut packet = vec![
        16,
        u8::try_from(41 + cipher.len()).map_err(|_| "RSA ciphertext exceeds rev289 login frame")?,
        255,
        1,
        33,
        0,
    ];
    for crc in checksums {
        packet.extend(crc.to_be_bytes());
    }
    packet.push(cipher.len() as u8);
    packet.extend(cipher);
    Ok(packet)
}

pub struct SessionWire {
    decoder: Isaac,
    encoder: Isaac,
    input: VecDeque<u8>,
    pending: Option<(u8, i32)>,
}
impl SessionWire {
    pub fn new(seed: [u32; 4]) -> Self {
        Self {
            decoder: Isaac::new(seed.map(|n| n.wrapping_add(50))),
            encoder: Isaac::new(seed),
            input: VecDeque::new(),
            pending: None,
        }
    }
    pub fn feed(&mut self, bytes: &[u8]) -> Result<Vec<(u8, Vec<u8>)>, String> {
        self.input.extend(bytes);
        let mut packets = Vec::new();
        loop {
            let (op, mut size) = match self.pending {
                Some(pair) => pair,
                None => {
                    let Some(obfuscated) = self.input.pop_front() else {
                        break;
                    };
                    let op = obfuscated.wrapping_sub(self.decoder.next_u32() as u8);
                    (op, i32::from(sizes::SERVER_SIZES[op as usize]))
                }
            };
            if size < 0 {
                let width = (-size) as usize;
                if self.input.len() < width {
                    self.pending = Some((op, size));
                    break;
                }
                size = 0;
                for _ in 0..width {
                    size = (size << 8) | i32::from(self.input.pop_front().unwrap());
                }
            }
            let n = size as usize;
            if self.input.len() < n {
                self.pending = Some((op, size));
                break;
            }
            packets.push((op, self.input.drain(..n).collect()));
            self.pending = None;
        }
        Ok(packets)
    }
    pub fn encode(&mut self, opcode: u8, body: &[u8]) -> Result<Vec<u8>, String> {
        let size =
            sizes::client_size(opcode).ok_or_else(|| format!("unknown client opcode {opcode}"))?;
        let mut len = Vec::new();
        match size {
            -1 => len.push(u8::try_from(body.len()).map_err(|_| "packet too long")?),
            -2 => len.extend(
                u16::try_from(body.len())
                    .map_err(|_| "packet too long")?
                    .to_be_bytes(),
            ),
            n if usize::try_from(n).ok() == Some(body.len()) => (),
            _ => {
                return Err(format!(
                    "client opcode {opcode}: expected {size} payload bytes, got {}",
                    body.len()
                ))
            }
        }
        let mut out = Vec::with_capacity(1 + len.len() + body.len());
        out.push(opcode.wrapping_add(self.encoder.next_u32() as u8));
        out.extend(len);
        out.extend(body);
        Ok(out)
    }
}

type Ws = WebSocket<MaybeTlsStream<TcpStream>>;
fn tcp(ws: &Ws) -> &TcpStream {
    match ws.get_ref() {
        MaybeTlsStream::Plain(socket) => socket,
        MaybeTlsStream::Rustls(stream) => &stream.sock,
        _ => unreachable!("only plain TCP and rustls transports are enabled"),
    }
}

#[derive(Default)]
pub struct Cancellation(Mutex<(bool, Option<TcpStream>)>);
impl Cancellation {
    pub fn stop(&self) {
        let mut state = self.0.lock().unwrap();
        state.0 = true;
        if let Some(socket) = state.1.take() {
            let _ = socket.shutdown(Shutdown::Both);
        }
    }
    pub fn check(&self) -> Result<(), String> {
        if self.0.lock().unwrap().0 {
            Err("session stopped".into())
        } else {
            Ok(())
        }
    }
    fn watch(&self, socket: &TcpStream) -> Result<(), String> {
        let mut state = self.0.lock().unwrap();
        if state.0 {
            return Err("session stopped".into());
        }
        state.1 = Some(socket.try_clone().map_err(|e| e.to_string())?);
        Ok(())
    }
}

fn next_message(ws: &mut Ws) -> Result<Vec<u8>, String> {
    loop {
        match ws.read().map_err(|e| format!("game websocket read: {e}"))? {
            Message::Binary(data) => return Ok(data.to_vec()),
            Message::Ping(_) => ws.flush().map_err(|e| e.to_string())?,
            Message::Pong(_) => (),
            Message::Close(_) => return Err("game peer closed account session".into()),
            _ => return Err("expected a binary game websocket frame".into()),
        }
    }
}
fn receive_exact(ws: &mut Ws, queued: &mut VecDeque<u8>, count: usize) -> Result<Vec<u8>, String> {
    while queued.len() < count {
        queued.extend(next_message(ws)?);
    }
    Ok(queued.drain(..count).collect())
}
pub struct GameSocket {
    ws: Ws,
    wire: SessionWire,
    received: VecDeque<u8>,
    outgoing: Vec<u8>,
    write_pending: bool,
    pub last_binary: Option<Instant>,
    pub last_pong: Option<Instant>,
}
pub fn connect(
    url: &str,
    probe: &str,
    username: &str,
    password: &str,
    checksums: [u32; 9],
    modulus: &str,
    exponent: &str,
    cancel: &Cancellation,
) -> Result<GameSocket, String> {
    let mut request = url.into_client_request().map_err(|e| e.to_string())?;
    if probe.len() == 36 && probe.bytes().enumerate().all(|(i, b)| match i {
        8 | 13 | 18 | 23 => b == b'-',
        14 => b == b'4',
        19 => matches!(b, b'8' | b'9' | b'a' | b'b'),
        _ => b.is_ascii_hexdigit(),
    }) {
        request.headers_mut().insert(
            "x-rs-game-probe",
            HeaderValue::from_str(probe).expect("UUID is a valid header value"),
        );
    }
    let uri = request.uri();
    let default_port = match uri.scheme_str() {
        Some("ws") => 80,
        Some("wss") => 443,
        _ => return Err("game URL must use ws or wss".into()),
    };
    let authority = uri.authority().ok_or("missing game server authority")?;
    if authority.as_str().contains('@') || uri.query().is_some() {
        return Err("invalid game server authority".into());
    }
    let host = uri
        .host()
        .ok_or("missing game server host")?
        .trim_start_matches('[')
        .trim_end_matches(']');
    cancel.check()?;
    let addresses = (host, uri.port_u16().unwrap_or(default_port))
        .to_socket_addrs()
        .map_err(|e| format!("game host resolution: {e}"))?;
    let deadline = Instant::now() + Duration::from_secs(15);
    let mut connected = None;
    let mut last_error = String::from("no usable game server address");
    for address in addresses {
        cancel.check()?;
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            break;
        }
        match TcpStream::connect_timeout(&address, remaining.min(Duration::from_secs(5))) {
            Ok(socket) => {
                connected = Some(socket);
                break;
            }
            Err(err) => last_error = format!("game connection: {err}"),
        }
    }
    let transport = connected.ok_or(last_error)?;
    cancel.watch(&transport)?;
    transport.set_nodelay(true).map_err(|e| e.to_string())?;
    transport
        .set_read_timeout(Some(Duration::from_secs(30)))
        .map_err(|e| e.to_string())?;
    transport
        .set_write_timeout(Some(Duration::from_secs(30)))
        .map_err(|e| e.to_string())?;
    request
        .headers_mut()
        .insert(SEC_WEBSOCKET_PROTOCOL, HeaderValue::from_static("binary"));
    let (mut ws, _) = tungstenite::client_tls_with_config(request, transport, None, None)
        .map_err(|e| format!("game WebSocket handshake: {e}"))?;
    cancel.check()?;
    ws.send(Message::binary(login_hello(username).to_vec()))
        .map_err(|e| e.to_string())?;
    let mut q = VecDeque::new();
    let status = receive_exact(&mut ws, &mut q, 9)?[8];
    if status != 0 {
        return Err(format!("game login hello rejected ({status})"));
    }
    let nonce = receive_exact(&mut ws, &mut q, 8)?;
    let mut rand = [0u8; 8];
    getrandom::fill(&mut rand).map_err(|e| format!("seed generation failed: {e}"))?;
    let seed = [
        u32::from_ne_bytes(rand[..4].try_into().unwrap()) % 99_999_999,
        u32::from_ne_bytes(rand[4..].try_into().unwrap()) % 99_999_999,
        u32::from_be_bytes(nonce[..4].try_into().unwrap()),
        u32::from_be_bytes(nonce[4..].try_into().unwrap()),
    ];
    cancel.check()?;
    ws.send(Message::binary(login_request(
        username, password, seed, checksums, modulus, exponent,
    )?))
    .map_err(|e| e.to_string())?;
    let status = receive_exact(&mut ws, &mut q, 1)?[0];
    if status != 2 {
        return Err(format!("game login rejected ({status})"));
    }
    receive_exact(&mut ws, &mut q, 2)?;
    tcp(&ws).set_read_timeout(None).map_err(|e| e.to_string())?;
    Ok(GameSocket {
        ws,
        wire: SessionWire::new(seed),
        received: q,
        outgoing: Vec::new(),
        write_pending: false,
        last_binary: None,
        last_pong: None,
    })
}
impl GameSocket {
    pub fn readable_fd(&self) -> RawFd {
        tcp(&self.ws).as_raw_fd()
    }
    pub fn set_polling(&mut self) -> Result<(), String> {
        tcp(&self.ws)
            .set_nonblocking(true)
            .map_err(|e| e.to_string())
    }
    pub fn needs_write(&self) -> bool {
        self.write_pending
    }
    pub fn try_read_batch(&mut self) -> Result<Option<Vec<(u8, Vec<u8>)>>, String> {
        loop {
            let packets = if self.received.is_empty() {
                match self.ws.read() {
                    Ok(Message::Binary(data)) => {
                        self.last_binary = Some(Instant::now());
                        self.wire.feed(&data)?
                    }
                    Ok(Message::Ping(_)) => {
                        self.write_pending = true;
                        self.flush()?;
                        continue;
                    }
                    Ok(Message::Pong(payload)) => {
                        if payload.as_ref() == b"fleet-state" {
                            self.last_pong = Some(Instant::now());
                        }
                        continue;
                    }
                    Ok(Message::Close(_)) => return Err("game peer closed account session".into()),
                    Ok(_) => return Err("expected a binary game websocket frame".into()),
                    Err(tungstenite::Error::Io(e))
                        if e.kind() == std::io::ErrorKind::WouldBlock =>
                    {
                        return Ok(None);
                    }
                    Err(e) => return Err(format!("game websocket read: {e}")),
                }
            } else {
                let packets = self.wire.feed(self.received.make_contiguous())?;
                self.received.clear();
                packets
            };
            if !packets.is_empty() {
                return Ok(Some(packets));
            }
        }
    }
    pub fn send(&mut self, op: u8, payload: &[u8]) -> Result<(), String> {
        self.outgoing.extend(self.wire.encode(op, payload)?);
        Ok(())
    }
    pub fn ping(&mut self) -> Result<(), String> {
        match self.ws.send(Message::Ping(b"fleet-state".to_vec().into())) {
            Ok(()) => Ok(()),
            Err(tungstenite::Error::Io(e)) if e.kind() == std::io::ErrorKind::WouldBlock => {
                self.write_pending = true;
                Ok(())
            }
            Err(e) => Err(format!("game websocket ping: {e}")),
        }
    }
    pub fn flush(&mut self) -> Result<(), String> {
        let result = if !self.outgoing.is_empty() {
            // Tungstenite retains partially written frames in its write buffer.
            // Resubmitting the message on WouldBlock would duplicate it.
            let data = std::mem::take(&mut self.outgoing);
            self.ws.send(Message::binary(data))
        } else if self.write_pending {
            self.ws.flush()
        } else {
            return Ok(());
        };
        self.write_pending = match result {
            Ok(()) => false,
            Err(tungstenite::Error::Io(e)) if e.kind() == std::io::ErrorKind::WouldBlock => true,
            Err(e) => return Err(format!("game websocket write: {e}")),
        };
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn opcode_stream_matches_bun_through_refills() {
        // Taken from the repository's io/Isaac.ts for these four seed words.
        let mut s = Isaac::new([1, 0xffff_ffff, 20_000, 0xdead_cafe]);
        let words: Vec<_> = (0..513).map(|_| s.next_u32()).collect();
        let indices = [0, 1, 2, 3, 255, 256, 257, 511, 512];
        let expected = [
            1293504527, 1366869505, 3442884472, 3804700155, 2688356249, 3370310906, 981755485,
            3147345922, 1369248417,
        ];
        assert_eq!(indices.map(|i| words[i]), expected);
    }
    // tungstenite supplies the callback's HTTP response error type.
    #[allow(clippy::result_large_err)]
    #[test]
    fn cancelling_a_challenged_login_closes_the_socket_before_credentials() {
        use std::{
            net::TcpListener,
            sync::{mpsc, Arc},
            thread,
        };
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let address = listener.local_addr().unwrap();
        let (hello_seen, hello) = mpsc::channel();
        let server = thread::spawn(move || {
            let (stream, _) = listener.accept().unwrap();
            stream
                .set_read_timeout(Some(Duration::from_secs(3)))
                .unwrap();
            let mut websocket = tungstenite::accept_hdr(
                stream,
                |_: &tungstenite::handshake::server::Request,
                 mut response: tungstenite::handshake::server::Response| {
                    response
                        .headers_mut()
                        .insert(SEC_WEBSOCKET_PROTOCOL, HeaderValue::from_static("binary"));
                    Ok(response)
                },
            )
            .unwrap();
            let message = websocket.read().unwrap();
            assert!(matches!(message,Message::Binary(data) if data.len()==2));
            hello_seen.send(()).unwrap();
            assert!(websocket.read().is_err());
        });
        let cancellation = Arc::new(Cancellation::default());
        let token = Arc::clone(&cancellation);
        let client = thread::spawn(move || {
            connect(
                &format!("ws://{address}/"),
                "00000000-0000-4000-8000-000000000000",
                "example",
                "test-only",
                [0; 9],
                "11",
                "1",
                &token,
            )
            .is_err()
        });
        hello.recv_timeout(Duration::from_secs(3)).unwrap();
        cancellation.stop();
        assert!(client.join().unwrap());
        server.join().unwrap();
    }
    #[test]
    fn nonblocking_reads_keep_partial_websocket_frames_and_login_tail() {
        use std::io::Write;
        use std::net::TcpListener;
        use tungstenite::protocol::Role;
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let stream = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        let (mut peer, _) = listener.accept().unwrap();
        let seed = [1, 2, 3, 4];
        let mut server = Isaac::new(seed.map(|w| w + 50));
        let op1 = 195u8.wrapping_add(server.next_u32() as u8);
        let op2 = 195u8.wrapping_add(server.next_u32() as u8);
        let mut client = GameSocket {
            ws: WebSocket::from_raw_socket(MaybeTlsStream::Plain(stream), Role::Client, None),
            wire: SessionWire::new(seed),
            received: VecDeque::from([op1, 50]),
            outgoing: Vec::new(),
            write_pending: false,
            last_binary: None,
            last_pong: None,
        };
        client.set_polling().unwrap();
        assert_eq!(
            client.try_read_batch().unwrap(),
            Some(vec![(195, vec![50])])
        );
        peer.write_all(&[0x82, 2, op2]).unwrap();
        assert_eq!(client.try_read_batch().unwrap(), None);
        peer.write_all(&[49]).unwrap();
        let deadline = std::time::Instant::now() + Duration::from_secs(2);
        loop {
            if let Some(packets) = client.try_read_batch().unwrap() {
                assert_eq!(packets, vec![(195, vec![49])]);
                break;
            }
            assert!(std::time::Instant::now() < deadline);
            std::thread::yield_now();
        }
    }
    #[test]
    fn fragmented_variable_packets_consume_each_opcode_seed_once() {
        let seed = [0xdead_beef, 2, 3, 4];
        let mut server = Isaac::new(seed.map(|s: u32| s.wrapping_add(50)));
        let expected: [(u8, Vec<u8>); 4] = [
            (181, vec![255]),
            (21, vec![7; 180]),
            (47, vec![6; 65_535]),
            (0, Vec::new()),
        ];
        let mut bytes = Vec::new();
        for (op, data) in &expected {
            bytes.push(op.wrapping_add(server.next_u32() as u8));
            match sizes::SERVER_SIZES[*op as usize] {
                -1 => bytes.push(data.len() as u8),
                -2 => bytes.extend((data.len() as u16).to_be_bytes()),
                n => assert_eq!(n as usize, data.len()),
            }
            bytes.extend(data);
        }
        let mut client = SessionWire::new(seed);
        let mut packets = Vec::new();
        for chunk in bytes.chunks(37) {
            packets.extend(client.feed(chunk).unwrap());
        }
        assert_eq!(packets, expected);
    }
}
