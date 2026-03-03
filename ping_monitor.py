import subprocess
import re
import time
import statistics
import datetime
import threading
import os
import csv

class PingMonitor:
    def __init__(self, ip_address, log_file, latency_callback=None):
        self.ip_address = ip_address
        self.log_file = log_file
        self.latency_callback = latency_callback
        self.is_running = False
        self.data_buffer = [] # Store latencies for current minute
        self.error_count = 0  # Count failed pings in current minute
        self.current_minute = None
        self._thread = None

    def start(self):
        if not self.is_running:
            self.is_running = True
            self._thread = threading.Thread(target=self._run_loop, daemon=True)
            self._thread.start()

    def stop(self):
        self.is_running = False
        if self._thread:
            self._thread.join(timeout=2)

    def _run_loop(self):
        print(f"Monitoring {self.ip_address}...")
        while self.is_running:
            try:
                # Windows ping command: ping -n 1 <IP>
                # Use a small timeout
                process = subprocess.Popen(
                    ["ping", "-n", "1", "-w", "1000", self.ip_address],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True
                )
                stdout, stderr = try_read_output(process)
                
                latency = self._parse_ping(stdout)
                now = datetime.datetime.now()
                minute_str = now.strftime("%Y-%m-%d %H:%M")

                if self.current_minute is None:
                    self.current_minute = minute_str

                if minute_str != self.current_minute:
                    self._calculate_and_log(self.current_minute)
                    self.current_minute = minute_str
                    self.data_buffer = []
                    self.error_count = 0

                if latency is not None:
                    self.data_buffer.append(latency)
                    if self.latency_callback:
                        self.latency_callback(latency)
                else:
                    self.error_count += 1
                    if self.latency_callback:
                        self.latency_callback("Timeout/Error")
                
                # Ping roughly every second
                time.sleep(1)

            except Exception as e:
                print(f"Error in ping loop: {e}")
                time.sleep(1)

        # Log remaining data on stop
        if self.data_buffer:
            self._calculate_and_log(self.current_minute)

    def _parse_ping(self, output):
        # Match "time=XXms", "time<1ms", or "tiempo=XXms" (Spanish)
        match = re.search(r"(?:time|tiempo)[=<]([\d\.]+)ms", output, re.IGNORECASE)
        if match:
            return float(match.group(1))
        return None

    def _calculate_and_log(self, minute):
        # Even if data_buffer is empty, we log if there were errors
        if not self.data_buffer and self.error_count == 0:
            return

        min_val = min(self.data_buffer) if self.data_buffer else 0
        max_val = max(self.data_buffer) if self.data_buffer else 0
        med_val = statistics.median(self.data_buffer) if self.data_buffer else 0

        file_exists = os.path.isfile(self.log_file)
        
        with open(self.log_file, "a", newline="") as f:
            writer = csv.writer(f)
            if not file_exists:
                writer.writerow(["timestamp", "min", "max", "median", "errors"])
            writer.writerow([minute, round(min_val, 2), round(max_val, 2), round(med_val, 2), self.error_count])
        
        print(f"Logged stats for {minute}: min={min_val}, max={max_val}, med={med_val}, errors={self.error_count}")

def try_read_output(process):
    try:
        stdout, stderr = process.communicate(timeout=2)
        return stdout, stderr
    except subprocess.TimeoutExpired:
        process.kill()
        return "", "Timeout"
