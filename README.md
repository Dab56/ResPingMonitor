# ResPingMonitor

A web application to monitor ping responses of an IP address with real-time statistics and historical logging.

## Software Requirements

To run this project on another computer, you will need:

1.  **Python 3.7 or higher**: [Download here](https://www.python.org/downloads/)
2.  **Windows OS**: The application is currently optimized to parse the output of the Windows `ping` command (supports English and Spanish systems).
3.  **Internet Connection**: Required for the frontend to load `Plotly.js` from a CDN.

## Installation & Setup

1.  **Copy the project files** to the target computer.
2.  **Open a terminal** (cmd or PowerShell) in the project folder.
3.  **Install the dependencies**:
    ```bash
    pip install -r requirements.txt
    ```
4.  **Run the application**:
    ```bash
    python app.py
    ```
5.  **Access the web app**:
    Open your browser and go to `http://localhost:5000`

## Project Structure
- `app.py`: Flask server and API endpoints.
- `ping_monitor.py`: Background thread logic for pinging and statistics.
- `logs/`: Directory where `.csv` logs are stored.
- `static/`: CSS and Javascript files.
- `templates/`: HTML templates.
