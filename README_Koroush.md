## Individual Contributions

The following summarizes each team member's contributions, based on the project's Git commit history.

**Abdisalan Halane** laid the groundwork for the project, setting up the base project files, the initial PostgreSQL schema and the team's Git workflow, and building the first MQTT broker, ingester nodes and client application that the ingestion pipeline grew from. As the project matured, Abdisalan took the lead on data management and observability, adding the data retention policy, Prometheus metrics and per-user notifications. Abdisalan also brought the client side to life, writing the data writer that captures real host metrics and the example client application, and built the device gateway that lets external devices securely send their readings into the platform.

**Koroush Emari** built the first end-to-end telemetry flow, taking readings from a client publishing over MQTT all the way to the first live telemetry pages, and created the device simulator used to test the platform at scale. When the backend was restructured, Koroush integrated the MQTT ingestion pipeline into the new design so that the ingesters could scale independently and live updates could reach the dashboard across multiple Manager replicas. Koroush also built the System monitoring page, which brings live throughput, latency, ingester load and database health together in one place.

**Jason Khuu** created the initial proof of concept and set the containerized, Kubernetes-based direction that the project followed from then on. From there, Jason built the user-facing side of the platform, from the session database and user authentication to a redesigned frontend that updates in real time across the floor plan, device list and device pages. Jason also led a major reorganization of the codebase that made it much easier for the team to work in, deployed the platform onto DigitalOcean Kubernetes to provide the live application, and wrote the majority of this report.

---

## Lessons Learned and Concluding Remarks

One of the most important lessons was the value of separating the control path from the data path. When sensor readings were sent directly to the Manager over HTTP, the Manager had to handle every reading in addition to serving the website, which made it the bottleneck. Therefore, device registration was kept on HTTP while telemetry was sent over MQTT to separate ingesters, allowing ingestion to scale independently.

Another lesson was that adding replicas does not always increase throughput. During load testing, PostgreSQL reached its limit before the ingesters did, which matched the tradeoff anticipated in the proposal and showed the importance of measuring rather than assuming that scaling will help. Testing at scale also exposed problems that did not appear with only a few devices, such as device registrations timing out under heavy load. In addition, the project showed how reliability comes from small design decisions working together, since acknowledging messages only after they are saved, ignoring duplicate readings and shutting down gracefully meant that deleting pods during load testing lost no data.

Moving between environments was another learning experience. A file name that only differed by capitalization worked on macOS but broke the Docker build on Linux, minikube was limited by the memory available to Docker Desktop, and DigitalOcean required a container registry and block storage. Hence, separate minikube and DigitalOcean manifests were maintained.

In conclusion, the project delivers a cloud-native platform that collects, stores and visualizes real-time telemetry from many devices through a single interface. It runs on DigitalOcean Kubernetes with persistent storage, automatically scales its ingesters under load and provides monitoring of every backend component. Future improvements include per-device MQTT credentials with TLS, a CI/CD pipeline and database optimizations to further increase throughput.
