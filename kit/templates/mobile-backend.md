## Overview

An iOS app and an Android app share one API, with push notifications and photos.

TODO: who uses it, and how many people.

## Goals and non-goals

- The two apps have the same features.
- The apps stay useful on a slow network.
- Not a goal: TODO

## Components

| Name | What it is | Group |
| --- | --- | --- |
| iOS app | Swift | Apps |
| Android app | Kotlin | Apps |
| API | Node.js | Backend |
| Push service | Sends notifications | Backend |
| Database | PostgreSQL | Data |
| File storage | Photos | Data |

## Main flows

1. The app calls the API over HTTPS.
2. The API reads and writes the database.
3. A photo goes to the file storage, and the database keeps its address.
4. The API asks the push service to tell the other people.

TODO: what happens when a step fails.

## Data

PostgreSQL holds the accounts and the content. The photos are in the file storage.

TODO: how long it is kept, and how it is backed up.

## Security

Each request carries the token of the person. The link of a photo works for a short time.

TODO: where the secrets are kept.

## Decisions

- One API for the two apps: a rule is written once.
- TODO
