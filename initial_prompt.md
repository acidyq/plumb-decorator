{\rtf1\ansi\ansicpg1252\cocoartf2867
\cocoatextscaling0\cocoaplatform0{\fonttbl\f0\fswiss\fcharset0 Helvetica;}
{\colortbl;\red255\green255\blue255;}
{\*\expandedcolortbl;;}
\margl1440\margr1440\vieww11520\viewh8400\viewkind0
\pard\tx720\tx1440\tx2160\tx2880\tx3600\tx4320\tx5040\tx5760\tx6480\tx7200\tx7920\tx8640\pardirnatural\partightenfactor0

\f0\fs24 \cf0 \
```markdown\
# System Specification & Prompt for Claude Code\
\
## Objective\
[cite_start]You are tasked with building a lightweight, highly interactive, fully client-side web application that serves as a **2D Scale-Accurate Floor Plan & Furniture Placement Tool**[cite: 1, 3, 5]. [cite_start]The goal of this application is to allow users to upload an image of an apartment floor plan, calibrate its pixel dimensions to real-world measurements, and dynamically drag, drop, rotate, and arrange scale-accurate furniture models within the space[cite: 1, 3, 9].\
\
## Technical Stack Constraints\
- [cite_start]**Frontend Framework:** Vanilla HTML5, CSS3, and modern JavaScript (ES6+), or built as a single-component React.js application[cite: 5, 6].\
- [cite_start]**Canvas Engine:** Fabric.js (v5+) or Konva.js for high-performance 2D vector object interaction[cite: 7].\
- [cite_start]**Dependencies:** Minimize external runtime dependencies[cite: 5]. [cite_start]Use a CDN for the Canvas library if built as vanilla JS[cite: 5]. [cite_start]No backend server or external database is allowed; all state management must remain purely client-side[cite: 5, 31].\
\
---\
\
## Architecture & Core Modules\
\
### 1. The Scale Calibration Engine\
[cite_start]A digital image contains only pixel data and does not possess real-world spatial context[cite: 8, 9]. You must implement a two-point visual calibration system:\
1. [cite_start]**Interactive Ruler UI:** Allow the user to draw a temporary linear vector path directly across a known dimension on the floor plan image (e.g., a wall labeled as 12 feet / 144 inches)[cite: 9].\
2. [cite_start]**Dimension Input:** Prompt the user to input the real-world distance represented by that vector line in inches[cite: 9].\
3. [cite_start]**Ratio Calculation:** Dynamically compute and store the Global Scaling Factor using the following formula[cite: 10]:\
   Ratio = (Vector Length in Pixels) / (Real Distance in Inches)\
\
### 2. Embedded Furniture Database (JSON Schema)\
[cite_start]Pre-load the application canvas tray with the following exact product dimensions parsed from product specification sheets[cite: 16]. [cite_start]All bounding boxes generated for the canvas must resolve their dimensions dynamically based on the Global Scaling Factor[cite: 12, 13]:\
Width in Pixels = Real Width (inches) * Ratio\
Depth in Pixels = Real Depth (inches) * Ratio\
\
\{\
  "categories": [\
    \{\
      "name": "Seating & Living Room",\
      "items": [\
        \{\
          "id": "lavenhorne_sofa",\
          "name": "Lavenhorne Reclining Sofa (3-Seater)",\
          "width_in": 87.00,\
          "depth_in": 42.00,\
          "height_in": 43.00,\
          "reclined_depth_in": 69.00,\
          "notes": "Distance between arms: 70.00\\""\
        \},\
        \{\
          "id": "reclining_loveseat",\
          "name": "Reclining Loveseat (2-Seater)",\
          "width_in": 77.00,\
          "depth_in": 42.00,\
          "height_in": 43.00,\
          "reclined_depth_in": 69.00,\
          "notes": "Wall clearance needed: 3.00\\""\
        \},\
        \{\
          "id": "entertainment_center",\
          "name": "Entertainment Center / TV Stand",\
          "width_in": 60.00,\
          "depth_in": 14.80,\
          "height_in": 24.33,\
          "notes": "Assembled max width: 94.25\\""\
        \}\
      ]\
    \},\
    \{\
      "name": "Tables Set (Schulyr Set)",\
      "items": [\
        \{\
          "id": "cocktail_table",\
          "name": "Cocktail Table (Coffee Table)",\
          "width_in": 47.63,\
          "depth_in": 25.50,\
          "height_in": 18.00\
        \},\
        \{\
          "id": "cocktail_shelf",\
          "name": "Cocktail Table Lower Shelf",\
          "width_in": 47.00,\
          "depth_in": 23.88,\
          "height_in": 12.25\
        \},\
        \{\
          "id": "end_tables",\
          "name": "End Tables (Includes 2)",\
          "width_in": 23.88,\
          "depth_in": 25.50,\
          "height_in": 24.00\
        \},\
        \{\
          "id": "end_shelf",\
          "name": "End Table Lower Shelf",\
          "width_in": 23.00,\
          "depth_in": 23.88,\
          "height_in": 17.88\
        \}\
      ]\
    \}\
  ]\
\}\
\
### 3. Interaction Mechanics & Canvas Rules\
- [cite_start]**Layering Hierarchy:** The uploaded floor plan image must lock to the bottom layer (selectable: false, evented: false)[cite: 35, 60]. [cite_start]All furniture sprites must render on top layers[cite: 36, 61].\
- [cite_start]**Drag & Drop / Vector Injection:** Clicking an item from the sidebar menu must instantiate an interactive bounding box at the center of the viewport matching the scale-calculated pixel measurements[cite: 37, 62].\
- [cite_start]**Rotation Handles:** Every furniture object must display standard transformation controls, specifically focusing on an explicit top anchor point allowing fine-tuned, continuous 360-degree rotation to line up flush with walls[cite: 14, 38, 63].\
- **Visual Distinction / Textures:**\
  - [cite_start]Render furniture bounding boxes with clean semi-transparent fills (e.g., #5c544e80) and a solid crisp outline[cite: 39, 64].\
  - [cite_start]Overlay legible text labels directly in the center of the bounding boxes indicating the item name and dimensions (e.g., "Loveseat (77\\" x 42\\")")[cite: 40, 65].\
  - [cite_start]Ensure font sizes or text elements scale proportionally or remain readable when zoomed out[cite: 41, 66].\
- [cite_start]**Collision Detection UI (Optional Milestone):** Implement an axis-aligned bounding box (AABB) or Oriented Bounding Box (OBB) intersection check[cite: 42, 67]. [cite_start]If any two furniture objects intersect, dynamically shift their stroke borders to a warnings-only color (e.g., soft red #e06c75)[cite: 15, 43, 68].\
\
---\
\
## User Interface & Design Requirements\
[cite_start]Create a modern, minimalistic workspace UI layout tailored for high-accuracy blueprint designs[cite: 44, 69]:\
- **Left Sidebar Panel:**\
  - [cite_start]Floor Plan Upload zone (drag-and-drop file target)[cite: 44, 69].\
  - [cite_start]Calibration controls (a "Calibrate Scale" toggle button with user instruction labels)[cite: 45, 70].\
  - [cite_start]Categorized Furniture Catalog accordion containing simple add buttons for each pre-defined piece[cite: 46, 71].\
- [cite_start]**Main Canvas Window:** Takes up the remaining viewport space[cite: 47, 72]. [cite_start]Must support standard mouse-wheel zooming and click-and-drag viewport panning for tracking placement in tight room corners[cite: 48, 73].\
- [cite_start]**Bottom Status Bar:** Live status readouts showing current Global Scaling Ratio (e.g., Scale: 2.34 pixels/inch) and helper prompts reminding users of tool active states[cite: 49, 74].\
\
## Steps to Execute Generation\
1. [cite_start]Initialize the project file structure with clean segregation of layout markup, style layouts, and interaction scripts[cite: 50, 75].\
2. [cite_start]Implement the canvas initialization logic along with dynamic window-resizing handlers[cite: 51, 76].\
3. [cite_start]Write the math wrapper tracking mouse coordinates during scale selection vectors[cite: 52, 77].\
4. [cite_start]Build the injection mapping looping over the JSON database variables[cite: 53, 78].\
5. [cite_start]Review the layout rendering output to ensure that when items rotate, text elements track with their coordinates seamlessly[cite: 54, 79].}