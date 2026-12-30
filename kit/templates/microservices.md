## Overview

A shop made of small services. Each one has its own database and its own team.

TODO: who uses it, and how many people.

## Goals and non-goals

- A service is released without the others.
- When one service stops, the others still answer.
- Not a goal: TODO

## Components

| Name | What it is | Group |
| --- | --- | --- |
| Web app | React | Client |
| API gateway | Routes and limits | Edge |
| Auth | Signs people in | Edge |
| Users | Accounts | Services |
| Orders | Carts and orders | Services |
| Catalog | Products | Services |
| Users DB | PostgreSQL | Data |
| Orders DB | PostgreSQL | Data |
| Catalog DB | MongoDB | Data |

## Main flows

1. The web app calls the API gateway over HTTPS.
2. The gateway checks the person with Auth.
3. It calls Users, Orders or Catalog with gRPC.
4. The service answers from its own database.

TODO: what happens when a step fails.

## Data

Each service owns its database. No other service reads it directly.

TODO: how long it is kept, and how it is backed up.

## Security

Only the gateway is open to the internet. Each service checks the caller.

TODO: where the secrets are kept.

## Decisions

- One database for each service: a table changes without asking the other teams.
- TODO
