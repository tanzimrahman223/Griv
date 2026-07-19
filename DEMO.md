# Griv demo guide

This dataset is synthetic and is available only when `NODE_ENV=development`. It contains no real person, email inbox, password, gym membership, or delivery-provider identifier.

## Prepare or reset the demo

Apply migrations, then create a clean demo account:

```text
npm run db:migrate
npm run demo:seed
```

Running `npm run demo:seed` again replaces only the synthetic demo user and recreates the complete presentation dataset. To remove it without recreating it, run:

```text
npm run demo:reset
```

Development-only login:

- Email: `demo@griv.local`
- Password: `DemoTraining1!`

These credentials are intentionally public and synthetic. Never reuse this password for another account or configure this user in production.

## Ideal presentation flow

1. **Register or log in.** Log in with the demo credentials for the populated experience. Briefly show registration separately if account creation is part of the presentation.
2. **View dashboard.** Highlight today's required workout, the pending action, current streak, weekly completion, selected gym, schedule, and recent history.
3. **Select gym.** Open **Settings → Gym** and demonstrate search and replacement. The seeded gym is synthetic. For a real location check-in, replace it with the presentation device's current gym/location and choose an appropriate 75–300 metre radius.
4. **Configure schedule.** Open **Settings → Workout schedule**. The demo always makes the seed date a required day, plus two additional weekly days, so check-in is available immediately.
5. **Demonstrate location check-in.** Explain why location is collected, request browser permission, and show accuracy/geofence feedback. If no Google Maps browser key is configured, use the clearly labelled development/manual mode. Never enter a private home address in a recorded presentation.
6. **Show active timer.** Keep the page open and device unlocked. Explain that the server counts only short intervals between consecutive accurate in-gym samples; client elapsed time is not trusted.
7. **Show completion.** For a time-limited presentation, use a temporary development schedule duration or a prepared completed record rather than modifying verified seconds manually. Show the completion state and updated streak.
8. **Show workout history.** Point out the completed, missed, and abandoned examples, filters, statistics, and explicit location-data controls.
9. **Show accountability notifications.** Open the accepted synthetic partner. Development mode logs email previews instead of calling Brevo when no key is configured. Show the existing notification log behavior without sending to a real recipient.

After presenting, run `npm run demo:reset` if the local demo account should be removed.
