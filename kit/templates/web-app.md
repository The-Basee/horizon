## Overview

People use a web app and a mobile app. One API answers both, and slow work goes to a queue.

TODO: who uses it, and how many people.

## Goals and non-goals

- The two apps show the same data.
- A slow task never makes a person wait.
- Not a goal: TODO

## Components

| Name | What it is | Group |
| --- | --- | --- |
| Web app | Next.js 16 | Client |
| Mobile app | React Native | Client |
| REST API | Go | Server |
| Job queue | RabbitMQ | Server |
| Worker | Python | Server |
| PostgreSQL | Main database | Data |
| Redis | Cache | Data |
| Stripe | Payments | External |

## Main flows

1. The app calls the REST API over HTTPS.
2. The API reads PostgreSQL, and Redis for what is asked often.
3. The API puts slow work in the job queue.
4. The worker takes it and charges the card with Stripe.

TODO: what happens when a step fails.

## Data

PostgreSQL holds everything that must not be lost. Redis can be emptied at any time.

TODO: how long it is kept, and how it is backed up.

## Security

Only the API reaches the data. Card numbers stay at Stripe.

TODO: where the secrets are kept.

## Decisions

- A queue between the API and the worker: a payment that fails is tried again.
- TODO
