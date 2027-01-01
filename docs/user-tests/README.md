# Tests with people outside the team

Five developers who have never seen Horizon, one hour each. At least one on each system, and at least two who usually use Excalidraw.
Try this script once with someone of the team first: that one does not count.

## Before

- Record the screen only with permission, and delete the recording after the notes. No names in this repository.
- Say: "We test the app, not you. Say aloud what you think. I will not help, and that is part of the test."
- Do not correct the app between two tests, except for a problem that stops everyone.

## Tasks

Start the clock when the person has read the task. A person who gives up counts as over the limit.

1. **Limit 10 min.** "Install Horizon from the releases page, make a diagram of two or three parts, and save it as a picture." The warning of
   the system counts in the time.
2. **Limit 5 min.** "Build this system." Give the text below, never a picture.
3. "Add a cache and a monitoring service, where you think they belong."

### The system of task 2

> An online shop. In the group **Apps**: a web app and a mobile app. In the group **Services**: an API gateway, an order service, a payment
> service and a notification service. Outside the groups: PostgreSQL, RabbitMQ, Stripe and SendGrid.
>
> The web app and the mobile app call the gateway, "HTTPS" for the web app. The gateway calls the order service and the payment service. The
> order service reads and writes PostgreSQL, "SQL", and calls the payment service. The payment service calls Stripe. The order service and
> the payment service send events to RabbitMQ, "events" for the order service. RabbitMQ gives them to the notification service, which calls
> SendGrid.

10 components, 2 groups, 11 connections, 3 labels.

## Notes

| Minute | What happened | Type | Seriousness |
|---|---|---|---|
| 03:20 | Searched "Postgre SQL", nothing found | missing icon | 2 |

Type: hesitation, error, manual correction, missing icon, remark. Seriousness: 1 blocks, 2 slows down, 3 small. The same problem for three
people or more is a 1.

## Questions at the end

What was the hardest? What did you expect that was missing? Would you use it in your next hackathon? Instead of what? What would you remove?

## Results

No test was made yet. Write each one here, as it is, also when a limit is not reached: the team then decides if V0 waits.

| Person | System | Task 1 | Task 2 | Task 3 | Arrows or labels corrected by hand |
|---|---|---|---|---|---|
| Median, limits | | ≤ 10 min | ≤ 5 min | | 0 |
