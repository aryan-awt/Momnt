Momnt — put it online (about 15 minutes, free tiers)

1. supabase.com → New project. (If you set up the earlier version, make a new project.)
2. SQL Editor → paste all of setup.sql → Run.
3. Authentication → Sign In / Providers → Email → turn OFF "Confirm email".
4. Project Settings → API → copy the Project URL and the anon (publishable) key into config.js.
   Never use the service_role / secret key.
5. app.netlify.com/drop → upload the whole folder (or zip). You get an https link.
   Camera and location only work over https.
6. Open the link, create your account, then Profile → Invite.
   Install: Android Chrome ⋮ → Add to Home screen. iPhone Safari → Share → Add to Home Screen.

How it works
- Friends see your posts for 24 hours. After that they move to your Archive, which only you see.
- Nearby is off until you turn it on and lasts 10 minutes. People are matched within roughly 0.5–1.5 km.
  Only a rough grid square is stored. Someone using a fake GPS could appear in an area they are not in.
- A friend request must be accepted. Block hides both of you from each other.
- There is no "forgot password" or reporting yet. Add them before opening it to strangers.
