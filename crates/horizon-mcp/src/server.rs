//! The end of the link that is in the app.

use std::collections::BTreeMap;
use std::future::Future;
use std::io;
use std::sync::{Arc, Mutex, PoisonError};

use interprocess::local_socket::tokio::{Listener, Stream};
use interprocess::local_socket::traits::tokio::Listener as _;
use tokio::io::{AsyncWriteExt, BufReader};
use tokio::sync::mpsc;

use crate::message::{Failure, Outcome, Reply, Request, VERSION, read_line, to_line};

/// What the app does with the calls.
pub trait Host: Send + Sync + 'static {
    fn call(&self, request: Request) -> impl Future<Output = Outcome> + Send;
    /// The names of the connected agents, each time they change.
    fn agents_changed(&self, names: Vec<String>);
}

type Agents = Mutex<BTreeMap<u64, String>>;

/// Answers every client until the app stops. One client never stops the others.
pub async fn serve(listener: Listener, host: Arc<impl Host>) {
    let agents = Arc::new(Agents::default());
    for number in 0..=u64::MAX {
        match listener.accept().await {
            Ok(stream) => {
                let (host, agents) = (Arc::clone(&host), Arc::clone(&agents));
                tokio::spawn(async move {
                    if let Err(error) = talk(stream, number, &host, &agents).await {
                        eprintln!("the link with an agent broke: {error}");
                    }
                    if change(&agents, |agents| agents.remove(&number).is_some()) {
                        host.agents_changed(names(&agents));
                    }
                });
            }
            Err(error) => {
                eprintln!("an agent could not connect: {error}");
                // for example too many open files: do not turn in circles
                tokio::time::sleep(std::time::Duration::from_millis(100)).await;
            }
        }
    }
}

async fn talk(
    stream: Stream,
    number: u64,
    host: &Arc<impl Host>,
    agents: &Agents,
) -> io::Result<()> {
    // a few answers wait here when the client reads slowly, then the calls wait
    let (answers, mut ready) = mpsc::channel::<Vec<u8>>(16);
    let write = async {
        while let Some(line) = ready.recv().await {
            (&stream).write_all(&line).await?;
        }
        Ok(())
    };
    // the first to end closes the link, also when a call still runs: its client is gone
    tokio::select! {
        end = read(&stream, number, host, agents, answers) => end,
        end = write => end,
    }
}

async fn read(
    stream: &Stream,
    number: u64,
    host: &Arc<impl Host>,
    agents: &Agents,
    answers: mpsc::Sender<Vec<u8>>,
) -> io::Result<()> {
    let mut from = BufReader::new(stream);
    while let Some(line) = read_line(&mut from).await? {
        let request: Request = match serde_json::from_slice(&line) {
            Ok(request) => request,
            Err(error) => {
                let outcome = Outcome::Error(Failure::new("INVALID_MESSAGE", error.to_string()));
                send(&answers, id_of(&line), outcome).await;
                continue;
            }
        };
        if request.v != VERSION {
            let message = "Horizon was updated. Restart your AI client to use the new version.";
            let outcome = Outcome::Error(Failure::new("VERSION", message));
            send(&answers, request.id, outcome).await;
            continue;
        }
        let name = request.client.clone();
        if change(agents, |agents| {
            agents.insert(number, name.clone()) != Some(name)
        }) {
            host.agents_changed(names(agents));
        }
        let (host, answers) = (Arc::clone(host), answers.clone());
        tokio::spawn(async move {
            let id = request.id;
            let outcome = host.call(request).await;
            send(&answers, id, outcome).await;
        });
    }
    Ok(())
}

async fn send(answers: &mpsc::Sender<Vec<u8>>, id: u64, outcome: Outcome) {
    let reply = Reply {
        v: VERSION,
        id,
        outcome,
    };
    match to_line(&reply) {
        // the client may be gone: then nobody waits for this answer
        Ok(line) => drop(answers.send(line).await),
        Err(error) => eprintln!("an answer has no JSON form: {error}"),
    }
}

/// The number of a call that cannot be read, so that its sender knows which one failed.
fn id_of(line: &[u8]) -> u64 {
    serde_json::from_slice::<serde_json::Value>(line)
        .ok()
        .and_then(|message| message["id"].as_u64())
        .unwrap_or_default()
}

fn change<T>(agents: &Agents, action: impl FnOnce(&mut BTreeMap<u64, String>) -> T) -> T {
    action(&mut agents.lock().unwrap_or_else(PoisonError::into_inner))
}

fn names(agents: &Agents) -> Vec<String> {
    change(agents, |agents| agents.values().cloned().collect())
}
