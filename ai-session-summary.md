### AI Assistance & Verification

When it comes to AI use in our project, our main goal was verification. We made the design and architecture decisions ourselves. We primarily used AI to review our Kubernetes verification scripts and the code we wrote to extend existing UI templates.

In [ai-session.md](ai-session.md), we go into more detail about a limitation we ran into during testing. WWe tried an AI assisted approach where we manually set the ingester count back to two, but the HPA could bump it back up again. We also explain what we looked for when running our verification scripts. While the system was under load, we watched the ingesters’ CPU usage and checked whether the replica count went up. Then, in a separate test, we restarted the PostgreSQL pod and went back to the site to make sure the readings from before the restart were still there.
