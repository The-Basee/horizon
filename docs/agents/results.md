# Results with real agents

**Nothing was measured yet.** A series is about 36 runs of paid models, so a person starts it. Write every run here, also those that failed.

## How to run a series

Six tasks, in three clients, two times each, from an empty Horizon:

1. "Draw a web app with an API and a database."
2. "Draw a Next.js site that calls a Go API. The API uses PostgreSQL, and sends jobs through Redis pub/sub to a Python worker that calls an LLM."
3. A text of 300 words that names 20 components. Write the list of the components before the first run.
4. After task 2: "Replace Redis with Kafka and add monitoring."
5. "Draw a food delivery app."
6. In a clone of a real repository: "Draw the architecture of this project."

Change one text at a time between two series. Otherwise nothing can be learned.

| Measure | How |
| --- | --- |
| Components that are missing or invented | Against a list written before the run |
| Wrong icons | A person looks |
| Layout defects | `check_diagram` |
| Calls, and refused calls | The log of the client |
| Time | From the prompt to the exported picture. The goal is a median of 2 minutes at most |

## Runs

| Date | Client and version | Model | Task | Missing / invented | Wrong icons | Defects | Calls / refused | Time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
