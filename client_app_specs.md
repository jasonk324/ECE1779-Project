#### 3. Client Application

Alongside the simulator, a client application is provided to demonstrate how a real device would connect to the platform. The client/datawriter.py script uses psutil to sample the host machine's CPU, RAM and disk usage and writes each value into an output buffer file under outputbuffs/. The client/exampleclientapp.py application then reads each sensor's buffer using the readbuffer path and regex defined in client/exampleconfig.json, registers the device and sends its readings at the configured update interval.
