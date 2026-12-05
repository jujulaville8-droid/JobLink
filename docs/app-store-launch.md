# JobLink app: store launch pack

The app lives in `mobile/` (Expo SDK 57, React Native). Bundle ID / package:
`com.joblinkantigua.app`. Expo project: `thejuujmeisters-team/joblinks-antigua`.
The app is for job seekers; employers are sent to the website.

## 1. Accounts the owner must create

| Account | Cost | Time | Notes |
|---|---|---|---|
| Apple Developer Program | US$99 / year | 1-2 days (individual), 1-2+ weeks (organization, needs a D-U-N-S number) | Individual is fastest; the store then shows the owner's legal name as seller. Organization shows "JobLink" but needs a D-U-N-S number. |
| Google Play Console | US$25 once | ID verification, usually 1-3 days | **New personal accounts must run a closed test with at least 12 testers opted in for 14 continuous days before production.** Organization accounts (D-U-N-S) skip this. The site's Android tester banner already collects testers. |
| Expo (EAS) | Free tier is enough | Instant | The project already belongs to `thejuujmeisters-team`. Builds run in Expo's cloud; no Mac needed. |

## 2. One-time setup after the accounts exist

1. **Supabase > Authentication > Providers > Apple**: enable, and add `com.joblinkantigua.app` under *Client IDs*. Native Sign in with Apple uses Apple's ID token, so no Services ID or secret key is needed for the app.
2. **Supabase > Authentication > URL configuration**: keep `joblinks://auth-callback` in the redirect allow list (Google sign-in in the app).
3. **EAS environment** (Expo dashboard > project > Environment variables, production): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (publishable key only, never service role), `EXPO_PUBLIC_SITE_URL=https://joblinkantigua.com`.
4. **Apple**: in App Store Connect create the app record (name, bundle ID `com.joblinkantigua.app`, SKU `joblink-ios`). EAS creates the signing certificate and enables the Sign in with Apple capability on first build.
5. **Google Play**: create the app, then upload the first `.aab` to the *Internal testing* track (Play requires one manual upload before automated submissions).

## 3. Build and submit

```
cd mobile
npx eas-cli build --platform android --profile production   # .aab for Play
npx eas-cli build --platform ios --profile production       # .ipa for App Store / TestFlight
npx eas-cli submit --platform ios --latest                  # to App Store Connect / TestFlight
npx eas-cli submit --platform android --latest              # to Play (after the first manual upload)
```

`preview` builds an installable Android `.apk` for quick phone testing. Version numbers auto-increment (`appVersionSource: remote`).

## 4. Store listing copy

**App name:** JobLink: Jobs in Antigua
**Apple subtitle (30):** Local jobs, Antigua & Barbuda
**Google short description (80):** Find jobs in Antigua & Barbuda, apply in minutes and track every application.
**Category:** Business (both stores). **Price:** Free. **Ads:** none. **In-app purchases:** none.
**Apple keywords (100):** jobs,antigua,barbuda,caribbean,careers,hiring,work,vacancies,resume,cv,employment,hotel,hospitality

**Description:**

> JobLink is Antigua & Barbuda's career network. Find real local jobs, apply in minutes and keep track of every application, all in one place.
>
> FIND WORK THAT FITS
> - Search jobs from local employers by title, company or keyword
> - Filter by full time, part time, seasonal or contract
> - See pay, location and what each role needs before you apply
>
> APPLY IN MINUTES
> - Apply with your JobLink profile and a short introduction
> - Save jobs to come back to later
> - Follow every application from sent to interview
>
> STAND OUT
> - Build your profile and add a photo
> - Attach your resume, or build one with the free JobLink resume builder
> - Turn on notifications so you never miss an update
>
> Your JobLink account works on the app and on joblinkantigua.com. Employers post jobs and review applicants on the website.

**Support URL:** https://joblinkantigua.com/about · **Support email:** hello@joblinkantigua.com
**Privacy policy:** https://joblinkantigua.com/privacy (section 7 covers the app)
**Account deletion URL (Play):** https://joblinkantigua.com/delete-account (also in app: Account > Delete account)

## 5. Privacy answers

Both stores: no tracking, no ads, no data sold, data encrypted in transit, users can delete their account in the app.

| Data | Collected | Linked to user | Purpose |
|---|---|---|---|
| Name, email, phone | Yes | Yes | App functionality, account management |
| Photos (profile photo, only if chosen) | Yes | Yes | App functionality |
| Documents (resume, only if uploaded) | Yes | Yes | App functionality |
| Other user content (introductions, profile) | Yes | Yes | App functionality |
| Coarse location (country from IP at signup) | Yes | Yes | App functionality (application rules) |
| User ID | Yes | Yes | App functionality |
| Device ID (push token, only if notifications allowed) | Yes | Yes | App functionality |
| Precise location, contacts, browsing history, health, financial | No | | |

Google Play: data is not shared with third parties beyond service providers (Supabase hosting, email delivery), collection is required for an account, and deletion is available.

**Content rating:** answer the questionnaire honestly: no violence, gambling or mature content; the app shows employer-written job listings. Expect 4+ (Apple) / Everyone (Google).

## 6. Notes for Apple App Review

> JobLink is a job board for Antigua & Barbuda. Job seekers search and apply for jobs in the app. Employers manage listings on our website, so an employer account sees a notice pointing to the website.
> Demo account (job seeker): [email] / [password]. Sign in on the Account tab.
> Sign in with Apple and Google are offered alongside email. Account deletion: Account tab > Delete account.
> The app has no purchases. Push notifications are optional.

Create a dedicated demo seeker account with a filled-in profile before submitting; do not use a real person's account.

## 7. Screenshots

Apple: 6.9-inch iPhone (1320x2868) at minimum; Google: at least 2 phone screenshots (min 1080 px short side) and a 1024x500 feature graphic. Capture from the production build on a real phone or simulator: Jobs list, a job's details, Apply, Applications, Profile.

## 8. Already done in code

- In-app account deletion (both stores require it).
- Sign in with Apple next to Google on iPhone (guideline 4.8).
- Opaque 1024 px app icon; Android adaptive icon; white Android notification icon.
- Display name JobLink; support email hello@joblinkantigua.com.
- App sign-ups record the signup country server side (`/api/auth/capture-country`), so the geo gate covers Google/Apple sign-ups made in the app.
- Privacy policy section for the app.
- The app does not link to Stripe or any web purchase (Apple guideline 3.1.1).
