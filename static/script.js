document.addEventListener('DOMContentLoaded', () => {
    const ipInput = document.getElementById('ipAddress');
    const startBtn = document.getElementById('startBtn');
    const stopBtn = document.getElementById('stopBtn');
    const logSelect = document.getElementById('logFiles');
    const loadLogBtn = document.getElementById('loadLogBtn');
    const refreshLogsBtn = document.getElementById('refreshLogsBtn');
    const statusIndicator = document.getElementById('statusIndicator');
    const statusText = statusIndicator.querySelector('.status-text');
    const liveLatency = document.getElementById('liveLatency');

    let currentLogFile = null;
    let monitoredIp = null; // IP monitored in THIS tab
    let pollInterval = null;
    let statusPollInterval = null;

    // Initialize Chart
    const initChart = () => {
        const layout = {
            paper_bgcolor: 'rgba(0,0,0,0)',
            plot_bgcolor: 'rgba(0,0,0,0)',
            font: { color: '#94a3b8', family: 'Inter' },
            margin: { t: 40, r: 40, b: 40, l: 60 },
            xaxis: {
                title: 'Time',
                gridcolor: 'rgba(148, 163, 184, 0.1)',
                linecolor: 'rgba(148, 163, 184, 0.1)'
            },
            yaxis: {
                title: 'Latency (ms)',
                gridcolor: 'rgba(148, 163, 184, 0.1)',
                linecolor: 'rgba(148, 163, 184, 0.1)'
            },
            yaxis2: {
                title: 'Errors',
                titlefont: { color: '#f97316' },
                tickfont: { color: '#f97316' },
                overlaying: 'y',
                side: 'right',
                showgrid: false,
                zeroline: false
            },
            legend: { x: 0.5, y: -0.2, xanchor: 'center', orientation: 'h' },
            hovermode: 'x unified'
        };

        Plotly.newPlot('pingChart', [], layout, {
            responsive: true,
            displaylogo: false,
            modeBarButtonsToRemove: ['lasso2d', 'select2d']
        });
    };

    const updateChart = (data) => {
        const timestamps = data.map(d => d.timestamp);
        const mins = data.map(d => d.min);
        const maxs = data.map(d => d.max);
        const medians = data.map(d => d.median);
        const errors = data.map(d => d.errors);

        const traces = [
            {
                x: timestamps,
                y: errors,
                name: 'Errors',
                type: 'bar',
                marker: { color: 'rgba(249, 115, 22, 0.3)', line: { color: '#f97316', width: 1 } },
                yaxis: 'y2'
            },
            {
                x: timestamps,
                y: mins,
                name: 'Min',
                type: 'scatter',
                mode: 'lines',
                line: { color: '#ffffff', width: 1.5 }
            },
            {
                x: timestamps,
                y: medians,
                name: 'Median',
                type: 'scatter',
                mode: 'lines',
                line: { color: '#98c10d', width: 3 }
            },
            {
                x: timestamps,
                y: maxs,
                name: 'Max',
                type: 'scatter',
                mode: 'lines',
                line: { color: '#ef4444', width: 2 }
            }
        ];

        Plotly.react('pingChart', traces, {
            ...Plotly.relayout('pingChart', {}).layout, // Keep current zoom/pan
            paper_bgcolor: 'rgba(0,0,0,0)',
            plot_bgcolor: 'rgba(0,0,0,0)',
            font: { color: '#94a3b8', family: 'Inter' },
            xaxis: { title: 'Time', gridcolor: 'rgba(148, 163, 184, 0.1)' },
            yaxis: { title: 'Latency (ms)', gridcolor: 'rgba(148, 163, 184, 0.1)' },
            yaxis2: {
                title: 'Errors',
                titlefont: { color: '#f97316' },
                tickfont: { color: '#f97316' },
                overlaying: 'y',
                side: 'right',
                showgrid: false,
                zeroline: false
            },
            legend: { x: 0.5, y: -0.2, xanchor: 'center', orientation: 'h' }
        });
    };

    const fetchLogs = async () => {
        try {
            const resp = await fetch('/api/logs');
            const data = await resp.json();
            const currentSelection = logSelect.value;

            logSelect.innerHTML = '<option value="">Select a log file...</option>';
            data.logs.forEach(log => {
                const opt = document.createElement('option');
                opt.value = log;
                opt.textContent = log;
                logSelect.appendChild(opt);
            });

            if (currentSelection) logSelect.value = currentSelection;
        } catch (err) {
            console.error('Error fetching logs:', err);
        }
    };

    const loadHistory = async (filename) => {
        try {
            const resp = await fetch(`/api/history?file=${filename}`);
            const result = await resp.json();
            if (result.data) {
                updateChart(result.data);
            }
        } catch (err) {
            console.error('Error loading history:', err);
        }
    };

    const updateStatus = (isActive, ip = '', currentLatency = '-- ms') => {
        if (isActive) {
            statusIndicator.classList.add('status-active');
            statusText.textContent = `Monitoring ${ip}...`;
            startBtn.disabled = true;
            stopBtn.disabled = false;

            if (typeof currentLatency === 'number') {
                liveLatency.textContent = `${currentLatency} ms`;
                liveLatency.style.color = 'var(--success-color)';
            } else {
                liveLatency.textContent = currentLatency;
                liveLatency.style.color = 'var(--danger-color)';
            }
        } else {
            statusIndicator.classList.remove('status-active');
            statusText.textContent = 'Idle';
            startBtn.disabled = false;
            stopBtn.disabled = true;
            liveLatency.textContent = '-- ms';
            liveLatency.style.color = 'var(--text-muted)';
        }
    };

    const pollStatus = async () => {
        if (!monitoredIp) return;
        try {
            const resp = await fetch(`/api/status?ip=${monitoredIp}`);
            const data = await resp.json();
            updateStatus(data.active, data.ip, data.latest_latency || '-- ms');
        } catch (err) {
            console.error('Error polling status:', err);
        }
    };

    // Actions
    startBtn.onclick = async () => {
        const ip = ipInput.value.trim();
        if (!ip) return alert('Please enter an IP address');

        try {
            const resp = await fetch('/api/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ip })
            });
            const data = await resp.json();
            if (data.status === 'started' || data.status === 'already_running') {
                monitoredIp = ip;
                currentLogFile = data.file;
                updateStatus(true, ip);
                fetchLogs();
                // Start log history polling (10s)
                if (pollInterval) clearInterval(pollInterval);
                pollInterval = setInterval(() => loadHistory(currentLogFile), 10000);

                // Start live latency polling (1s)
                if (statusPollInterval) clearInterval(statusPollInterval);
                statusPollInterval = setInterval(pollStatus, 1000);

                if (data.status === 'already_running') {
                    // Try to find the latest log for this IP
                    const latest = [...logSelect.options].find(o => o.value.includes(ip.replace(/\./g, '_')));
                    if (latest) {
                        currentLogFile = latest.value;
                        loadHistory(currentLogFile);
                    }
                }
            }
        } catch (err) {
            alert('Failed to start monitoring');
        }
    };

    stopBtn.onclick = async () => {
        if (!monitoredIp) return;
        try {
            await fetch('/api/stop', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ip: monitoredIp })
            });
            updateStatus(false);
            monitoredIp = null;
            if (pollInterval) clearInterval(pollInterval);
            if (statusPollInterval) clearInterval(statusPollInterval);
        } catch (err) {
            console.error(err);
        }
    };

    loadLogBtn.onclick = () => {
        const file = logSelect.value;
        if (!file) return;
        currentLogFile = file;
        loadHistory(file);
        // If we load a log, we stop any live polling for now to avoid confusion
        if (pollInterval) {
            clearInterval(pollInterval);
            // We don't necessarily stop the backend monitor if it's running, 
            // but we stop the UI from jumping to the "live" end if the user is reviewing history.
        }
    };

    refreshLogsBtn.onclick = fetchLogs;

    // Initial load
    initChart();
    fetchLogs();

    // Check current status on page load
    fetch('/api/status')
        .then(r => r.json())
        .then(status => {
            if (status.active) {
                updateStatus(true, status.ip, status.latest_latency);
                // Start status polling
                statusPollInterval = setInterval(pollStatus, 1000);

                // Try to find the latest log for this IP
                fetchLogs().then(() => {
                    const latest = [...logSelect.options].find(o => o.value.includes(status.ip.replace(/\./g, '_')));
                    if (latest) {
                        currentLogFile = latest.value;
                        loadHistory(currentLogFile);
                        pollInterval = setInterval(() => loadHistory(currentLogFile), 10000);
                    }
                });
            }
        });
});
