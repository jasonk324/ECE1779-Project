# AI Interaction Record

When it comes to AI use in our project, our main goal was to use it for verification. We made the design and architecture decisions ourselves. We primarily used AI to review our verification scripts and the code we wrote to extend existing UI templates.

## 1. Reusing our frontend design patterns

When we first worked on the UI, we set up a pattern for how a page was put together. A page component handled things like fetching data, keeping track of state, and responding to user actions. It passed that information into a corresponding `_template.jsx` component, which returned the JSX for the page. We also pulled out helper components that could be used in more than one place.

One example from our early UI was the grid. Both the Environment and Control pages needed to show the same floor layout, but the Control page also needed to highlight the selected agent. We reused the same `Grid` component in both places and passed in the highlight where it was needed. The grid grouped the agents by cell in one place, and `Grid_template.jsx` handled rendering. That meant we could change how the grid worked without having to make the same change on both pages.

We used AI to check how we adapted those components and templates to new use cases. We showed it the templates and helpers we had already written and asked it to review the new code that reused them. We reviewed its feedback on syntax and small template adjustments, then applied the suggestions we thought were necessary.
