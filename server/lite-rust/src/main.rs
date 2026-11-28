mod actions;
mod catalog;
mod movement;
mod runtime;
mod sdk_state;
mod state;
mod wire;
mod world;

fn main() {
    let mode = std::env::args().nth(1);
    if mode.as_deref() == Some("--source-tree") {
        println!(
            "{}",
            option_env!("RS_LITE_SOURCE_TREE").unwrap_or("development")
        );
        return;
    }
    if mode.as_deref() != Some("--worker") {
        eprintln!("Usage: lite-client-rust --worker");
        std::process::exit(2);
    }
    if let Err(error) = runtime::run() {
        eprintln!("Lite worker: {error}");
        std::process::exit(1);
    }
}
