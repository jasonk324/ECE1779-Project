### Validating Components

Our verification scripts for DigitalOcean are in the `helper_scripts` folder. The folder contains scripts for different checks, along with a main `choose.py` script that lets you use the up and down arrows to select a script and press Enter to run it.

```
python helper_scripts/choose.py
```

#### Demonstrating Database Persistence

To test persistence, we used `start_stop_postgres_script.py` to stop the PostgreSQL pod while readings were coming in. Once new readings stopped appearing, we restarted the pod and refreshed the site. Readings from before the shutdown were still there because PostgreSQL came back up with the same volume.

#### Horizontal Pod Autoscaling (HPA)

To test autoscaling, we used `auto_scale_combined.py` to clear old devices and readings if needed and wait for the ingester count to return to two. We then started a simulation from the UI and used the script’s HPA output to watch CPU usage and see the number of ingesters go up.
