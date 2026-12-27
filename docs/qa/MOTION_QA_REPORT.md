# Motion QA

|Check|Result|
|---|---|
|Frame time during a full story scroll, 1440 by 900, Apple M5|284 frames, median 16.7 ms, slowest 16.8 ms|
|Native scrolling|Yes. No scroll events are cancelled.|
|Pause motion|Stops the scene, saved across reload. Tested in three engines.|
|Reduced motion|Scene changes in single steps. CSS transitions are off.|
|No WebGL|Still picture remains. Tested in three engines.|
|Quality steps|Triggered under software rendering with a 4x slower processor|

Not tested: real phones, low-end Android, battery use, and context loss during use.
