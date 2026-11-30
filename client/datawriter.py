import psutil
import threading
import time 
import os
import signal

# Global Path IDs
CPUUSAGEPATH  = 0
RAMUSAGEPATH  = 1
DISKUSAGEPATH = 2

# GLOBAL For CWD & paths
CWD = os.getcwd()
PATHS = [
    os.path.join(CWD, "outputbuffs", "cpuusage"),
    os.path.join(CWD, "outputbuffs", "ramusage"),
    os.path.join(CWD, "outputbuffs", "diskusage"),
]


def create_output_buffer(file_path, buffer_size=8192):
    """
    Create an output buffer to a specific file path.
    
    :param file_path: Path where the buffered output will be written.
    :param buffer_size: Buffer size in bytes (default: 8 KB).
    :return: Buffered file object ready for writing.
    """
    try:
        # Ensure directory exists
        os.makedirs(os.path.dirname(file_path), exist_ok=True)

        # Open file with buffering enabled
        file_obj = open(file_path, mode="a", buffering=buffer_size, encoding='utf-8')
        return file_obj

    except (OSError, IOError) as e:
        print(f"Error creating buffer for {file_path}: {e}")
        return None


class MetricsWriter:
    tick = 2

    def outputDiskMetrics(self):
        self.write_metrics(PATHS[DISKUSAGEPATH], lambda: psutil.disk_usage('/'))

    def outputCPUUsage(self):
        self.write_metrics(PATHS[CPUUSAGEPATH], lambda: psutil.cpu_percent(interval=1))

    def outputMemUsage(self):
        self.write_metrics(PATHS[RAMUSAGEPATH], lambda: psutil.virtual_memory().percent)

    def write_metrics(self, file_path, sample):
        buffer_file = create_output_buffer(file_path)
        if buffer_file is None:
            return

        with buffer_file:
            while not self.threadStopEvent.is_set():
              if os.fstat(buffer_file.fileno()).st_size == 0:
                buffer_file.seek(0)
                buffer_file.write(f"{sample()}\n")
                print(f"{sample()}\n")
                buffer_file.flush()
              self.threadStopEvent.wait(self.tick)

    def __init__(self):
        self.threadStopEvent = threading.Event()
        self.threads = [
            threading.Thread(target=self.outputDiskMetrics),
            threading.Thread(target=self.outputCPUUsage),
            threading.Thread(target=self.outputMemUsage),
        ]

    def start(self):
        for thread in self.threads:
            thread.start()

    def request_shutdown(self, *_):
        self.threadStopEvent.set()

    def wait(self):
        for thread in self.threads:
            while thread.is_alive():
                # Let the main thread handle SIGINT between joins on Windows.
                thread.join(timeout=0.1)

if __name__ == "__main__":
    beginListener = MetricsWriter()
    signal.signal(signal.SIGINT, beginListener.request_shutdown)
    beginListener.start()
    beginListener.wait()
