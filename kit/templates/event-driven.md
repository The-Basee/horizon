## Overview

Each service tells what happened, and the others react. No service waits for another one.

TODO: who uses it, and how many people.

## Goals and non-goals

- A new consumer is added without a change in the producers.
- A consumer that stops loses no event.
- Not a goal: TODO

## Components

| Name | What it is | Group |
| --- | --- | --- |
| Orders | Takes orders | Producers |
| Payments | Takes payments | Producers |
| Event bus | Kafka | Events |
| Schema registry | Checks events | Events |
| Email | Tells the customer | Consumers |
| Stock | Counts what is left | Consumers |
| Analytics | Daily numbers | Consumers |

## Main flows

1. Orders publishes "Order placed" on the event bus.
2. Payments publishes "Paid" when the money arrives.
3. The schema registry checks the form of each event.
4. Email, Stock and Analytics each read the events at their own speed.

TODO: what happens when a step fails.

## Data

The bus keeps the events, so that a consumer can read them again. Each service keeps its own data.

TODO: how long it is kept, and how it is backed up.

## Security

Each service can write only its own events. An event holds ids, not private data.

TODO: where the secrets are kept.

## Decisions

- Kafka and not direct calls: the producers do not know who listens.
- TODO
