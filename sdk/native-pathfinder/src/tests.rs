use super::*;
use hyper::client::conn::http1::{handshake, SendRequest};

async fn call(
    client: &mut SendRequest<Full<Bytes>>,
    method: Method,
    path: &str,
    body: Value,
) -> (StatusCode, hyper::HeaderMap, Value) {
    let request = Request::builder()
        .method(method)
        .uri(path)
        .header("Host", "pathfinding")
        .body(Full::new(Bytes::from(body.to_string())))
        .unwrap();
    let response = client.send_request(request).await.unwrap();
    let (parts, body) = response.into_parts();
    let json = serde_json::from_slice(&body.collect().await.unwrap().to_bytes()).unwrap();
    (parts.status, parts.headers, json)
}

#[tokio::test]
async fn http_and_door_state() {
    let map = Path::new(env!("CARGO_MANIFEST_DIR")).join("../collision-data.json");
    let jobs = start_solver(map).await.unwrap();
    let (a, b) = tokio::io::duplex(65536);
    tokio::spawn(serve(a, jobs.clone()));
    let (mut client, conn) = handshake(TokioIo::new(b)).await.unwrap();
    tokio::spawn(conn);
    let (status, _, body) = call(&mut client, Method::GET, "/health", Value::Null).await;
    assert_eq!((status, body), (StatusCode::OK, json!({"status":"ok"})));
    let (status, headers, _) = call(&mut client, Method::GET, "/query", Value::Null).await;
    assert_eq!(status, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(headers[header::ALLOW], "POST");
    assert_eq!(
        call(
            &mut client,
            Method::POST,
            "/query",
            json!({"type":"tile","level":4,"x":1,"z":2})
        )
        .await
        .0,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        call(&mut client, Method::GET, "/missing", Value::Null)
            .await
            .0,
        StatusCode::NOT_FOUND
    );

    // The Wizards' Tower diagonal door is open in the shared snapshot. A
    // single requesting bot can exclude it without changing the next route.
    let query = json!({"type":"route","level":0,"srcX":3109,"srcZ":3172,"destX":3106,"destZ":3161,"maxWaypoints":500});
    let (status, _, open) = call(&mut client, Method::POST, "/query", query.clone()).await;
    assert_eq!(status, StatusCode::OK);
    let last = json!({"level":0,"x":3106,"z":3161});
    assert_eq!(open["waypoints"].as_array().unwrap().last(), Some(&last));
    let mut blocked = query.clone();
    blocked["blockedDoors"] = json!([{"level":0,"x":3107,"z":3162}]);
    let (status, _, closed) = call(&mut client, Method::POST, "/query", blocked).await;
    assert_eq!(status, StatusCode::OK);
    assert_ne!(closed["waypoints"].as_array().unwrap().last(), Some(&last));
    assert_eq!(
        call(&mut client, Method::POST, "/query", query).await.2,
        open
    );

    let cases: Value = serde_json::from_str(include_str!("../expected.json")).unwrap();
    let graph: Value = serde_json::from_reader(flate2::read::GzDecoder::new(
        &include_bytes!("../data/graph.gz")[..],
    ))
    .unwrap();
    let catalog: Vec<_> = graph["edges"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|e| e["transport"] == true)
        .map(|e| e["p"].clone())
        .collect();
    assert!(!catalog.is_empty());
    let check = json!({"id":catalog[0]["id"],"version":catalog[0]["transportVersion"]});
    assert_eq!(
        call(
            &mut client,
            Method::POST,
            "/install-transports",
            json!(catalog)
        )
        .await
        .0,
        StatusCode::OK
    );
    assert_eq!(
        call(
            &mut client,
            Method::POST,
            "/install-transports",
            json!([catalog[0], catalog[0]])
        )
        .await
        .0,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        call(
            &mut client,
            Method::POST,
            "/validate-transport",
            check.clone()
        )
        .await
        .2["current"],
        true
    );
    let mut sample = Value::Null;
    for case in cases.as_array().unwrap() {
        let mut q = case["request"].clone();
        q["queuedAt"] = json!(0);
        q["queueDeadline"] = json!(9007199254740991u64);
        let (status, _, answer) = call(&mut client, Method::POST, "/route", q.clone()).await;
        assert_eq!(status, StatusCode::OK, "{} {}", case["name"], answer);
        assert_eq!(answer["id"], q["id"]);
        assert_eq!(answer["plan"], case["plan"], "{}", case["name"]);
        assert_eq!(answer["reason"], case["reason"], "{}", case["name"]);
        assert_eq!(answer["error"], case["error"], "{}", case["name"]);
        assert_eq!(answer["npcStand"], case["npcStand"], "{}", case["name"]);
        assert_eq!(answer["shared"]["pid"], std::process::id());
        assert_eq!(answer["hotTransportCatalog"], true);
        if q["opts"].get("npcSize").is_none() {
            sample = q;
        }
    }
    let mut legacy = sample.clone();
    legacy["opts"]["graph"] = json!("base");
    assert_eq!(
        call(&mut client, Method::POST, "/route", legacy).await.0,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        call(&mut client, Method::POST, "/install-transports", json!([]))
            .await
            .0,
        StatusCode::OK
    );
    assert_eq!(
        call(&mut client, Method::POST, "/validate-transport", check)
            .await
            .2["current"],
        false
    );
    sample["queueDeadline"] = json!(0);
    assert_eq!(
        call(&mut client, Method::POST, "/route", sample).await.2["reason"],
        "route_search_unavailable"
    );
    assert_eq!(
        call(&mut client, Method::POST, "/route", json!({})).await.0,
        StatusCode::BAD_REQUEST
    );
    let (_,_,after)=call(&mut client,Method::POST,"/query",json!({"type":"route","level":0,"srcX":3109,"srcZ":3172,"destX":3106,"destZ":3161,"maxWaypoints":500})).await;
    assert_eq!(after, open);
}
