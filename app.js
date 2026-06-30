const SHEET_ID = '1irN38wolUO67lABkQtlZB7Hpl-WHKa-OFmwuN6cBQyI';

async function fetchSheetData(sheetName) {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
    try {
        const response = await fetch(url);
        const text = await response.text();
        // The API returns text wrapped in a function call. Strip it.
        const jsonString = text.substring(text.indexOf('{'), text.lastIndexOf('}') + 1);
        const data = JSON.parse(jsonString);
        return data.table;
    } catch (error) {
        console.error('Error fetching sheet data:', error);
        return null;
    }
}

// Convert "H:MM:SS" to total seconds
function timeToSeconds(timeStr) {
    if (!timeStr) return 0;
    const parts = timeStr.split(':').map(Number);
    if (parts.length === 3) {
        return parts[0] * 3600 + parts[1] * 60 + parts[2];
    } else if (parts.length === 2) {
        return parts[0] * 60 + parts[1];
    }
    return 0;
}

// Convert total seconds back to "MM:SS"
function secondsToTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}

// -- Leaderboard Logic --
async function initLeaderboard() {
    const loader = document.getElementById('loader');
    const container = document.getElementById('podium-container');
    if (!container) return;

    const table = await fetchSheetData('Leaderboard');
    if (!table) {
        container.innerHTML = '<p>Error loading data</p>';
        return;
    }

    // Col 0: Team number, Col 8: Total Points (index 8 is 9th column)
    const teams = [];
    // Start from 1 to skip header if it's there, but actually the API sometimes separates headers to `cols` and data to `rows`.
    // Let's iterate all rows.
    table.rows.forEach(row => {
        const teamName = row.c[0] ? row.c[0].v : null;
        const points = row.c[8] ? parseInt(row.c[8].v) : 0;
        
        if (teamName && teamName.toLowerCase().startsWith('team')) {
            teams.push({ name: teamName, points: isNaN(points) ? 0 : points });
        }
    });

    // Sort descending
    teams.sort((a, b) => b.points - a.points);
    
    // We want top 4
    const top4 = teams.slice(0, 4);
    
    // Order for visual podium (2, 1, 3, 4)
    const renderOrder = [];
    if (top4[1]) renderOrder.push({...top4[1], rank: 2});
    if (top4[0]) renderOrder.push({...top4[0], rank: 1});
    if (top4[2]) renderOrder.push({...top4[2], rank: 3});
    if (top4[3]) renderOrder.push({...top4[3], rank: 4});

    loader.classList.add('hidden');
    
    renderOrder.forEach((team, index) => {
        const item = document.createElement('div');
        item.className = `podium-item rank-${team.rank}`;
        
        item.innerHTML = `
            <div class="team-info">
                <div class="team-name">${team.name.toUpperCase()}</div>
                <div class="team-score">${team.points} pts</div>
            </div>
            <div class="team-avatar">${team.name.replace(/[^0-9]/g, '') || team.name.charAt(0).toUpperCase()}</div>
            <div class="podium-bar">
                <span>${team.rank}</span>
            </div>
        `;
        container.appendChild(item);
    });

    // Animate podium elements with a staggered effect
    setTimeout(() => {
        document.querySelectorAll('.podium-item').forEach((item, idx) => {
            setTimeout(() => {
                item.classList.add('animate');
            }, idx * 150);
        });
    }, 100);
}

// -- Dashboard Logic --
async function initDashboard(sheetName) {
    const loader = document.getElementById('loader');
    const tableBody = document.getElementById('data-table-body');
    const podiumSmall = document.getElementById('podium-small-content');
    if (!tableBody) return;

    const table = await fetchSheetData(sheetName);
    if (!table) {
        tableBody.innerHTML = '<tr><td colspan="4">Error loading data</td></tr>';
        loader.classList.add('hidden');
        return;
    }

    const attendees = [];
    const teamStats = {};

    table.rows.forEach(row => {
        const teamNum = row.c[0] ? row.c[0].v : null;
        const attendeeName = row.c[1] ? row.c[1].v : null;
        const durationStr = row.c[5] ? row.c[5].f || row.c[5].v : null; // "f" has formatted string like "0:03:20"
        let trials = row.c[6] ? row.c[6].v : null;

        if (teamNum && teamNum.toLowerCase().startsWith('team') && attendeeName) {
            
            if (typeof trials === 'string') trials = parseInt(trials);
            if (isNaN(trials)) trials = 0;
            
            const seconds = timeToSeconds(durationStr);
            
            attendees.push({ teamNum, attendeeName, durationStr: durationStr || '0:00:00', trials });

            if (!teamStats[teamNum]) {
                teamStats[teamNum] = { totalSeconds: 0, totalTrials: 0, count: 0 };
            }
            teamStats[teamNum].totalSeconds += seconds;
            teamStats[teamNum].totalTrials += trials;
            teamStats[teamNum].count += 1;
        }
    });

    // Populate Table
    attendees.forEach(a => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${a.attendeeName}</td>
            <td>${a.teamNum.toUpperCase()}</td>
            <td>${a.durationStr}</td>
            <td>${a.trials}</td>
        `;
        tableBody.appendChild(tr);
    });

    // Populate Small Podium
    const teamAverages = Object.keys(teamStats).map(teamName => {
        const stats = teamStats[teamName];
        return {
            name: teamName,
            avgSeconds: stats.totalSeconds / stats.count,
            avgTrials: stats.totalTrials / stats.count
        };
    });

    // Sort by best duration (lowest time)
    teamAverages.sort((a, b) => a.avgSeconds - b.avgSeconds);

    if (podiumSmall) {
        teamAverages.forEach(team => {
            const div = document.createElement('div');
            div.className = 'podium-small-item';
            div.innerHTML = `
                <strong>${team.name.toUpperCase()}</strong>
                <span>⏱️ ${secondsToTime(team.avgSeconds)} | 🔄 ${team.avgTrials.toFixed(1)}</span>
            `;
            podiumSmall.appendChild(div);
        });
    }

    loader.classList.add('hidden');
    document.querySelector('.dashboard-grid').classList.remove('hidden');
    document.querySelector('.table-container').classList.remove('hidden');
}

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    const refreshBtn = document.getElementById('refresh-btn');
    
    function loadData() {
        const loader = document.getElementById('loader');
        if (loader) loader.classList.remove('hidden');
        
        const podiumContainer = document.getElementById('podium-container');
        if (podiumContainer) podiumContainer.innerHTML = '';
        
        const tableBody = document.getElementById('data-table-body');
        if (tableBody) tableBody.innerHTML = '';
        
        const podiumSmall = document.getElementById('podium-small-content');
        if (podiumSmall) podiumSmall.innerHTML = '';

        const dashGrid = document.querySelector('.dashboard-grid');
        if (dashGrid) dashGrid.classList.add('hidden');
        
        const tableContainer = document.querySelector('.table-container');
        if (tableContainer) tableContainer.classList.add('hidden');

        if (document.getElementById('podium-container')) {
            initLeaderboard();
        } else if (document.getElementById('data-table-body')) {
            const isPerfectMatch = window.location.pathname.includes('PerfectMatch');
            const sheetToFetch = 'Activity 1 - Articulate';
            initDashboard(sheetToFetch);
        }
    }

    if (refreshBtn) {
        refreshBtn.addEventListener('click', loadData);
    }

    // Initial load
    loadData();
});
