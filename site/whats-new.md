<!-- v0.3.19 -->
## What's new

<!-- shot: scan-deviation -->
- **3D scans, from measuring to rebuilding (beta):** load a scan (PLY, STL or OBJ) beside your design, clean it, stand it on a face and check its scale with a caliper. Click a face for its size, cut a pocket the scanned thing fits into, or turn sections into sketches and bodies and see in colour how far the rebuilt part is off. The assistant reads scans too. Scans are new: tell us what works with your scanner and what does not.
- **Put back what broke off (beta):** click the break on a scan and PartBuddy looks for the missing form in the rest of the part: its mirror image or a repeat round its axis. Pick a proposal, then take it as a piece to glue on or complete the scan as a template for the whole part. What was put back stays green, so it never passes for scanned.
- **SVG drawings in a second colour:** set a logo flush into the face for a multi-colour print, each colour with its own filament slot in Bambu Studio. A small editor recolours, deletes, moves and simplifies its parts first, and "Make printable" fixes what is too fine for your nozzle.
- **Your slicer project stays:** save the project in Bambu Studio, change the part, send it again. PartBuddy keeps your settings, your plate and painted surfaces and replaces only the shapes that changed. It asks before a part or its painting would be lost.
- **More by hand:** repeat a pocket, hole or boss in a row or a ring by a click on it, also on a loaded STEP file, and split a body along another one.
- **Try the fit first:** "Print a fit test" cuts out only the places you picked, so a hole and its peg can be printed before the whole part.
- **Measured, not guessed:** when the assistant needs sizes of your own things it shows a measuring sheet with empty fields and says where to put the caliper. It also asks where a part will be used, and warns when the material does not suit heat, sun or a lasting load.
- **Stronger and complete:** the print check hints where the load of a snap arm, a hinge pin or a screw boss crosses the layers. The sharing package adds a parts list, the layer to pause at for nuts and magnets, estimated grams and a text for a model page.
- **Linux, experimental:** a first AppImage for x86_64, contributed by csidirop. SolidCraft is installed separately.
- **SolidCraft 0.77.0:** recommended now. Wood screws, tee nuts, flange nuts, thin nuts and pan head screws join the standard parts, packed STEP files open, and most small open meshes are closed on import.
