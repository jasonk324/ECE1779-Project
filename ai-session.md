# AI Interaction Record

When it comes to AI use in our project, our main goal was to use it for verification. We made the design and architecture decisions ourselves. We primarily used AI to review our verification scripts and the code we wrote to extend existing UI templates.

## 1. Reusing our frontend design patterns

When we first worked on the UI, we set up a pattern for how a page was put together. A page component handled things like fetching data, keeping track of state, and responding to user actions. It passed that information into a corresponding `_template.jsx` component, which returned the JSX for the page. We also pulled out helper components that could be used in more than one place.

One example from our early UI was the grid. Both the Environment and Control pages needed to show the same floor layout, but the Control page also needed to highlight the selected agent. We reused the same `Grid` component in both places and passed in the highlight where it was needed. The grid grouped the agents by cell in one place, and `Grid_template.jsx` handled rendering. That meant we could change how the grid worked without having to make the same change on both pages.

We used AI to check how we adapted those components and templates to new use cases. We showed it the templates and helpers we had already written and asked it to review the new code that reused them. We reviewed its feedback on syntax and small template adjustments, then applied the suggestions we thought were necessary.

## 2. Making Kubernetes verification repeatable

While verifying persistence and autoscaling, we kept running the same `kubectl` commands by hand. For persistence, we needed to stop the PostgreSQL pod, wait for it to shut down, start it again, and check that we could still see readings from before the shutdown. For autoscaling, we needed a repeatable way to get back to two ingester replicas after a run that had scaled up to eight. We made reusable verification scripts for these checks and added a `choose.py` menu so we could run each one separately.

We wrote `choose.py` to keep the verification scripts accessible from one menu. We kept each script's display name and filename together in `SCRIPT_OPTIONS`, so we could add a new check without changing how the menu works.

We used AI to review the `kubectl` commands in our code and suggest small adjustments. The initial AI assisted approach was to set the ingester count to two manually. Live testing showed that the HPA could raise it again. We checked the syntax for waiting on the HPA's desired replica count and changed that step so the script waits for the HPA to return to two replicas after the load stops.

We ran the live checks ourselves on DigitalOcean. For persistence, we checked the site after PostgreSQL came back and looked for readings from before the shutdown. For autoscaling, we watched the HPA and the replica count while the workload was running. The scripts made those checks easier to repeat, and the live results showed us whether each workflow worked.

## 3. Expanding our verification scripts

Once we had a central `choose.py` menu that let us select verification scripts with the up and down arrows, we added more scripts. We wrote a cleanup script that uses `kubectl` to run a SQL query in the PostgreSQL pod. It can clear devices and their readings for one user or all users while keeping their accounts and sessions. We also added commands to check which pods were running and ready, along with a script that shows ingester CPU utilization against the HPA's target.

We wrote these scripts ourselves and used AI to check command syntax where needed and suggest clear names for the entries in `SCRIPT_OPTIONS`.
