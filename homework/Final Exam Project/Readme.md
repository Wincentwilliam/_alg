# Courier Dispatch Simulation

A courier company has one hub, a handful of couriers and a pile of packages. Who delivers what, in which order, and along which roads? And what happens when a road closes halfway through the day? This project answers those questions on a live 3D map, using real streets and algorithms written from scratch.

| | |
| --- | --- |
| Course | Introduction to Algorithms, final Exam Project |
| Author | 洪偉升 - 111310523 - 資工三 |
| Built with | React, Vite, Tailwind CSS, MapLibre GL JS |
| Languages | English, Traditional Chinese, Simplified Chinese |

![Overview of the simulation in Kinmen](docs/images/overview.png)

*Figure 1. Five couriers deliver 14 packages in Kinmen by motorbike, car and truck. The white circle is the hub.*

## Contents

1. [What this project is](#1-what-this-project-is)
2. [How it works](#2-how-it-works)
3. [The algorithms and their formulas](#3-the-algorithms-and-their-formulas)
4. [Running the program](#4-running-the-program)
5. [Inside the website](#5-inside-the-website)
6. [Road incidents and how they are calculated](#6-road-incidents-and-how-they-are-calculated)
7. [Project structure](#7-project-structure)
8. [Data sources and known limits](#8-data-sources-and-known-limits)

## 1. What this project is

The program simulates one working round of a small delivery fleet. When a city opens, it:

1. loads the road network and turns it into a graph;
2. places a hub and 14 packages at random points on that network;
3. divides the packages between five couriers;
4. finds a good delivery order for each courier;
5. calculates the exact roads to drive;
6. moves the couriers, and replans their routes when an incident gets in the way.

Nobody draws a route by hand. Every line on the map is the output of an algorithm, and the Algorithms tab shows what each one cost to run.

Kinmen, Taipei and Jakarta are included as ready-made cities. Any other city can be searched for by name.

## 2. How it works

### 2.1 From streets to a graph

OpenStreetMap describes a street as a list of points. The program converts this into a directed graph:

- every point becomes a **node**;
- every piece of road between two neighbouring points becomes an **edge**;
- a two-way street gives two edges, and a one-way street gives one.

Footpaths, steps, private roads, driveways and parking aisles are left out because a courier cannot drive there.

One more step is needed. With one-way streets, a courier could enter a road and never get out. The program therefore keeps only a strongly connected component: a set of nodes in which every node can reach every other node.

![Road graph drawn over the map](docs/images/road-graph.png)

*Figure 2. The road graph of Kinmen, shown in amber. These are the roads the algorithms can use.*

| City | Nodes | Edges | Area around the center |
| --- | ---: | ---: | --- |
| Kinmen | 6,486 | 14,208 | 3,400 m in each direction |
| Taipei | 9,216 | 17,240 | 1,900 m in each direction |
| Jakarta | 16,155 | 30,464 | 1,900 m in each direction |

### 2.2 The cost of a road

The best route is the fastest one, not the shortest one, so each edge is measured in seconds:

    cost (seconds) = length (m) / (speed (km/h) / 3.6)

For example, 100 m of residential road at 30 km/h costs 100 / 8.33 = 12 seconds.

The speed is an **assumed value for each road type**, not the signposted limit:

| Road type | Assumed speed |
| --- | ---: |
| Motorway | 70 km/h |
| Trunk road | 60 km/h |
| Primary road | 50 km/h |
| Secondary road | 45 km/h |
| Tertiary road | 40 km/h |
| Unclassified road | 35 km/h |
| Residential street | 30 km/h |
| Service road | 20 km/h |
| Living street | 15 km/h |

Link roads, such as ramps, use slightly lower values. The full list is in `src/roadGraph.js`.

### 2.3 From packages to moving couriers

    road graph + packages
        -> K-Means              which courier takes which package
        -> Dijkstra             travel time between all stops of one courier
        -> Nearest Neighbor     a first delivery order
        -> 2-Opt                a better delivery order
        -> A*                   the exact roads for every leg
        -> simulation           the couriers drive

Each courier starts at the hub, waits 20 simulated seconds at every delivery, and returns to the hub. At 1x speed, one real second equals 15 simulated seconds.

### 2.4 Vehicles

| Vehicle | Given to |
| --- | --- |
| Motorbike | The two couriers with the shortest routes |
| Car | The two couriers in between |
| Truck | The courier with the longest route |

The vehicle shows which job a courier has. It does not change the speed, which depends only on the road, so the comparison between A* and Dijkstra stays fair.

## 3. The algorithms and their formulas

All algorithms are in `src/algorithms.js`. No routing library is used.

| Algorithm | Question it answers | Complexity |
| --- | --- | --- |
| K-Means | Which courier takes which package? | O(n * k * i) |
| Dijkstra, one to many | How long is the drive between any two stops? | O((V + E) log V) per start |
| Nearest Neighbor | What is a reasonable first order? | O(n^2) |
| 2-Opt | Can that order be improved? | O(n^2) per pass |
| A* | Which roads lead to the next stop? | O((V + E) log V) |
| Dijkstra, one to one | Is the A* answer really the best? | O((V + E) log V) |

Here n is the number of packages or stops, k the number of couriers, i the number of iterations, V the number of nodes and E the number of edges.

### 3.1 K-Means: sharing out the packages

**The idea.** Packages that lie close together should go to the same courier.

1. Choose k starting centers that are far apart.
2. Give each package to its nearest center.
3. Move each center to the average position of its packages.
4. Repeat steps 2 and 3 until nothing changes.

The formulas are:

    distance^2 = (x - cx)^2 + (y - cy)^2
    new center = (sum of x / count, sum of y / count)

Plain K-Means can give one courier six packages and another only one. This version adds a limit:

    maximum per courier = ceil(n / k) = ceil(14 / 5) = 3

When a group is too large, the package that is cheapest to move goes to another courier with room.

### 3.2 Dijkstra: measuring the travel times

**The idea.** Picture water spreading from one point through every street at the speed of traffic. The moment it reaches a place is the shortest travel time to that place.

    if dist[u] + cost(u, v) < dist[v]:
        dist[v] = dist[u] + cost(u, v)

The next node is always the one with the smallest known time, taken from a binary heap. The result is a table with the travel time between all stops of one courier. Because of one-way streets, the time from A to B can differ from the time from B to A.

### 3.3 Nearest Neighbor: a first order

**The idea.** From where you are, drive to the closest stop you have not visited yet.

    next stop = the unvisited stop j with the smallest D[current][j]

This is very quick, but it can leave an awkward stop for the end. That is why 2-Opt follows.

### 3.4 2-Opt: improving the order

**The idea.** If a route crosses itself, it can usually be untangled by reversing one part of it.

For a section from stop b to stop c, with a before it and d after it:

    before = D[a][b] + (b to c, driven forwards)  + D[c][d]
    after  = D[a][c] + (c to b, driven backwards) + D[b][d]

If `after` is smaller, the section is reversed. This repeats until no reversal helps. Running totals make each comparison a constant-time operation, even though driving backwards can take a different time.

    saving (%) = (1 - time after 2-Opt / time after Nearest Neighbor) * 100

A saving of 0 % is not an error. It means that 2-Opt found nothing to improve.

### 3.5 A*: finding the roads

**The idea.** Dijkstra searches in every direction. A* works the same way but prefers nodes that lie towards the destination.

    f(n) = g(n) + h(n)

    g(n) = travel time from the start to n
    h(n) = straight-line distance from n to the destination / 70 km/h

A straight line is never longer than the road, and 70 km/h is the highest speed in the graph. The estimate h(n) is therefore never too high, which is the condition for A* to return an optimal route.

**A small example.** The courier can continue through node P or node Q:

| Node | g(n) | h(n) | f(n) |
| --- | ---: | ---: | ---: |
| P | 40 s | 60 s | 100 s |
| Q | 45 s | 30 s | 75 s |

Dijkstra looks at P first because 40 is smaller than 45. A* looks at Q first because 75 is smaller than 100: Q is a little further along, but much closer to the goal.

The straight-line distance uses the haversine formula, with R = 6,371,000 m:

    a = sin^2(dLat / 2) + cos(lat1) * cos(lat2) * sin^2(dLon / 2)
    distance = 2 * R * asin(sqrt(a))

### 3.6 Reading the results

![Algorithms panel](docs/images/algorithms-panel.png)

*Figure 3. The Algorithms tab for one dispatch in Kinmen.*

Every A* route is calculated again with Dijkstra. Two lines are worth checking:

- **A\* and Dijkstra cost** should say *identical*. Both found equally fast routes.
- **Nodes explored** is normally lower for A*. In Figure 3 it is 10,297 against 24,004, or 43 %.

The table below shows the average of 50 random dispatches in each city.

| City | A* nodes explored | Dijkstra nodes explored | A* / Dijkstra | Average 2-Opt saving |
| --- | ---: | ---: | ---: | ---: |
| Kinmen | 11,996 | 26,905 | 45 % | 1.2 % |
| Taipei | 11,876 | 32,563 | 36 % | 2.8 % |
| Jakarta | 32,032 | 63,526 | 50 % | 4.0 % |

The cost was identical in all 150 dispatches. Packages are random, so a new run gives slightly different numbers. Milliseconds also depend on the computer, which makes nodes explored the fairer comparison.

## 4. Running the program

**You need** Node.js 20.19 or newer (22.12 or newer on version 22), an up-to-date browser such as Chrome with graphics acceleration turned on, and an internet connection for the map.

1. Open a terminal in the project folder, the one that contains `package.json`.
2. Install the packages. This is needed only once.

       npm install

3. Start the program.

       npm run dev

4. Open the address shown in the terminal, usually `http://localhost:5173`.
5. Kinmen loads and the couriers start on their own.

For a presentation, use the optimised version, usually at `http://localhost:4173`:

    npm run build
    npm run preview

To stop the program, press Ctrl+C in the terminal.

| Problem | What to do |
| --- | --- |
| `Could not read package.json` | The terminal is in the wrong folder. Use `cd` to go to the project folder. |
| The page opens but the map is empty | Check the internet connection and turn on graphics acceleration in the browser. |
| Port 5173 is in use | Another copy is running. Open the address that the terminal prints. |
| Road data cannot be loaded | The public road server is busy. Wait a minute, or use one of the three included cities. |

## 5. Inside the website

### 5.1 Top bar

| Control | What it does |
| --- | --- |
| Kinmen, Taipei, Jakarta | Flies to the city and starts a new dispatch |
| Search | Finds another city or town. Countries and very large regions are refused. |
| Use my location | Starts a dispatch around your position, if the browser allows it |
| Road graph | Shows or hides the graph used by the algorithms |
| New dispatch | Creates 14 new packages and plans everything again |
| History | Opens the saved simulations |
| Language | Switches the interface and the map labels |

### 5.2 The map

- **White circle:** the hub.
- **Small colored dots:** packages. They fade after delivery.
- **Round vehicle markers:** couriers. The small arrow on the edge points along the road.
- **Dim line:** the planned route.
- **Bright line:** the part already driven.

The movement on the map follows the simulation:

- At the start, the planned routes are drawn outwards from the hub, and each package appears when its route reaches it.
- Vehicles wait in a row beside the hub, pull out when they leave, and park there again when they finish.
- A ring opens around a package at the moment it is delivered.

If the computer is set to reduce motion, the opening is skipped and the vehicle and notification transitions are switched off.

### 5.3 Fleet tab

![Fleet tab](docs/images/fleet-tab.png)

*Figure 4. Live figures for the fleet and for each courier.*

The top shows the total distance, deliveries, active couriers, simulation clock, incidents, reroutes and detour. Below it, each courier has a vehicle, a status, a package count, a speed, a distance and a progress bar.

| Status | Meaning |
| --- | --- |
| Delivering | On the way to a customer |
| Rerouting | The route was replanned a moment ago |
| Returning to hub | All packages delivered, driving back |
| Completed | Back at the hub |

A courier at 0 km/h is usually handing over a package.

![Completed run](docs/images/completed-run.png)

*Figure 5. A finished run: 14 of 14 packages delivered and all couriers back at the hub.*

### 5.4 Algorithms and Events tabs

The Algorithms tab is explained in [section 3.6](#36-reading-the-results). The Events tab lists every incident, reroute and reopened road with its time.

### 5.5 Playback bar and keyboard

The bar at the bottom contains play and pause, the speeds 1x, 2x and 5x, three buttons that add an incident, and a switch for automatic incidents.

| Key | Action |
| --- | --- |
| Space | Play or pause |
| 1, 2, 5 | Simulation speed |
| N | New dispatch |
| G | Show or hide the road graph |
| H | Open or close the history |
| Esc | Close the history |

### 5.6 History and resume

![History](docs/images/history.png)

*Figure 6. Saved simulations. Unfinished ones can be continued.*

A running simulation is saved every two seconds, and also when it is paused or the page is closed. The save contains the courier positions, remaining packages, routes, incidents and clock, so **Resume simulation** continues from the last save. The list keeps the 30 newest simulations and can be searched by date or city.

### 5.7 Languages

![Traditional Chinese interface with the road graph](docs/images/language-and-graph.png)

*Figure 7. Taipei in Traditional Chinese with the road graph switched on.*

## 6. Road incidents and how they are calculated

An incident makes part of a road slow or closes it. Incidents appear automatically or through the buttons in the playback bar. At most four are active at once. If a fifth is added, the oldest is cleared.

![Incidents and reroute notifications](docs/images/reroute-notifications.png)

*Figure 8. Three active incidents. Affected couriers have already received a new route.*

### 6.1 Two separate numbers

Each incident has a **planning weight**, which tells A* how strongly to avoid the road, and a **driving factor**, which slows a courier that still has to use it.

    planning cost = normal cost * weight
    driving speed = normal speed * factor

| Incident | Weight | Driving factor | Duration (simulated) | Affected road, about |
| --- | ---: | ---: | ---: | ---: |
| Road construction | 12 | 20 % | 240 s | 180 m |
| Traffic jam | 4 | 30 % | 200 s | 260 m |
| Traffic accident | blocked | 10 % | 260 s | 90 m |

### 6.2 Worked example

Take 100 m of road at 30 km/h, which normally costs 12 seconds.

| Situation | Cost seen by A* | Actual driving time |
| --- | ---: | ---: |
| No incident | 12 s | 12 s |
| Traffic jam | 12 * 4 = 48 s | 12 / 0.30 = 40 s |
| Road construction | 12 * 12 = 144 s | 12 / 0.20 = 60 s |
| Traffic accident | infinite | 12 / 0.10 = 120 s |

Suppose a detour costs 30 seconds. With a jam, 30 is less than 48, so A* chooses the detour. If the detour costs 60 seconds, the courier stays on the road and drives slowly. The decision follows from the numbers and needs no special rule.

### 6.3 What happens when an incident appears

1. The program picks a stretch of road ahead of an active courier.
2. The weights of those edges are raised.
3. It checks which couriers still have to drive through that stretch.
4. For those couriers only, A* recalculates the route from the next node to the remaining stops.
5. The new route lights up, a notification appears and the event is logged.

The order of the remaining stops stays the same; only the roads between them change. If a closed road is the only way through, A* runs again with a weight of 100 instead of a full closure, so the courier can always finish.

![Fleet tab with incidents](docs/images/fleet-tab-incidents.png)

*Figure 9. The same run as Figure 4 after three incidents: three reroutes and 0.98 km of extra planned distance.*

The detour is the sum, over all reroutes, of:

    detour = length of the new remaining route - length of the old remaining route

It can be negative for a single courier. A* minimises time, so a new route may be shorter in distance but slower than the original one.

## 7. Project structure

    index.html                 page that loads the application
    package.json               packages and commands
    vite.config.js             build settings
    README.md                  this document
    docs/images/               pictures used in this document
    public/graphs/             saved road graphs of the three cities
    scripts/fetch-graph.mjs    downloads the road graph of a city
    src/main.jsx               starts the application
    src/App.jsx                interface, map layers and controls
    src/algorithms.js          K-Means, Dijkstra, Nearest Neighbor, 2-Opt, A*
    src/simulation.js          courier movement, incidents, rerouting, saving
    src/vehicles.js            vehicle drawings and map markers
    src/roadGraph.js           road download and graph building
    src/store.js               history and cached road graphs
    src/mapStyle.js            colors and layers of the map
    src/i18n.js                texts in three languages
    src/index.css              colors, fonts and basic styles

The calculation is kept apart from the interface: `algorithms.js` and `simulation.js` know nothing about the map or the buttons.

To add a city, add it to `PRESETS` in `src/App.jsx`, to `PLACES` in `scripts/fetch-graph.mjs` and to each language in `src/i18n.js`. Then run `node scripts/fetch-graph.mjs name-of-city`.

## 8. Data sources and known limits

**Sources**

- Road data: OpenStreetMap contributors, available under the Open Database License.
- Map tiles: OpenFreeMap, based on OpenMapTiles.
- Search: Nominatim. Road downloads for other cities: Overpass API.

**Known limits**

- Packages are random points on the road network, not real addresses.
- Speeds are assumed for each road type. Traffic lights and turn restrictions are not modelled.
- Nearest Neighbor with 2-Opt gives a good order, but not a guaranteed best one.
- K-Means uses straight-line distance, so it does not see rivers or one-way streets.
- The three included cities need no road download, but the background map always needs the internet.
- History is stored in the browser and disappears when the browser data is cleared.