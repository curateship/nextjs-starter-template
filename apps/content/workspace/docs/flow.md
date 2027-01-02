# Flow

A flow is a template you build from nodes on a canvas. Running it walks the
nodes one by one and ends with a video in a project. Tyler, 14 Nov 2026: "I
build the templates using the nodes and then when I run the flow, it will go
through each node step by step to build a video."

The task is `workspace/tasks/flow/01-flow-dashboard.md`. It is not the older
plan in `workspace/tasks/#maybe/flow/`, which copied one viral video in fixed
steps (Tyler: "Its a totally a different type of plan. Our is canvas based and
more flexibile").

## Tyler's rules

- **An AI node does only what its prompt says.** "No specific things ai should
  do. That should be compltely based on the prompts I give it." The app adds
  nothing about what to do. It adds only what is connected to the node, and
  the shape the answer must come back in so it can be read.
- **A node reads whatever has a line into it.** He picked "Draw a line from
  each". Many lines can go into a node and out of it.
- **A flow is a channel and a run is one video of it.** Tyler, 25 Nov 2026:
  "a flow discribes what the video channel is about as a whole and each
  step's promt discribes each video's scene", and "the flow's prompt is
  mainly for the structure of the video. It should never discribes a scene
  or details about the video itself. But it should however generate a random
  image prompt on step 1 (that I can customize)". So a node's prompt on the
  canvas says how every video is built at that step, and each run's step has
  its own Prompt card for that one video. A step's prompt never changes the
  flow. On the later steps: "Ai fills them. FOr example if an image has a
  laptop with a candle beside it and facing a window with outside snow
  falling. THe video step2 can suggest to animate the snow falling and make
  the candle flicker".
- **"Wait for my OK" is a switch on each AI node**, set while building.
- **The project is the last step.** Of the project box that was under Run:
  "this should be removed. its the last step". Run starts the run at once;
  the guide's last step, Save to a project, picks where it goes.
- **A run is a stepped guide.** "the way it was now is NOT stepped guide. This
  is how it should look", with his picture
  (`assets/pasted-image-1794672552219558000.png`).
- **A step is a node that makes something.** "paste a transcript is not a
  step. Generate a script is." "Have a step just to paste the transcript is
  making is unnessarryly long."
- **A node holds what it asks you for.** There are no nodes that only ask for
  something. What a node needs from you, such as a transcript or a raw video,
  is a box set inside it, the way an automation's Send email holds its own
  email (Tyler, 14 Nov 2026: "even the other canvas dashboard does not have
  nodes for a single use like you did here"). A line only carries what one
  node made into the next ("what does the text have anything to do with ai
  video").
- **An AI step runs when its button is pressed.** He picked "At each step's
  button", and pointed at "Generate script" in the footer.
- **Each step's words are written per node in the builder.** He picked
  "Written per node in the builder". "Mark as done" from the picture is left
  out, his pick.
- **No dollar limit on a flow.** He picked "No, project's limit is enough".
- **The panels copy Admin → Pages**: "Look at how admin > pages handles its
  panels".

## Where it is

Flow lives in the Projects dashboard and in every project since 28 Nov 2026
(Tyler: "I want to merge flow to projects"; the task is
`workspace/tasks/Content/05-flow-in-projects.md`). Until then it was a
dashboard of its own at `/admin/video-flow`, a link of the left menu.

- **The Flow row** of the Projects dashboard's Dashboards block, after Assets,
  at `/admin/projects?section=flow` (Tyler: "One Flow row, two tabs"). Its
  middle has Flows and Runs as tabs, first in each table's header. Admins
  only. Flow's own left page, with its cover, its lock and its Dashboards
  block, is gone ("Drop it"): the row uses the Projects dashboard's left
  panel, and the pages' rows stay in `video_flow_pages`, unread.
- **A project's Flow tab**, the seventh after Assets, at
  `/admin/projects/<id>?pane=flow` ("This project's runs"): the runs started
  from the project or saved into it, with **Run a flow** in the header. A
  run's steps open in place of the table, and the arrow in its header goes
  back to this table ("In the project's Flow tab"). A guest has no Flow tab.
  Below 1500px it is a choice of the project's tab dropdown. Its table has
  Run, State and Started, with no Project column: every row is this project's
  (`runs-tab.tsx`). The Flow row's Runs keeps Project.
- **The runs table on a phone.** In a list narrower than 448px the State sits
  under the run's name and the name has the row's width; it read "Pomo…"
  beside its State and bin until 28 Nov 2026.
- **The flows table on a phone.** In a list narrower than 448px when a flow
  was last changed sits under its name, "Sat", and the name runs to the
  buttons. The Updated column's heading held 115px for those three letters,
  so "Pomodoro study video" read "Pomodoro s..." (polish batch 9,
  30 Nov 2026).
- **A phone's three panel names** are "Flows", "Projects" and "Flow" on
  Flows, and "Runs", "Projects" and "Run" on Runs. The list was "Flow" too,
  the same word as the record beside it (polish batch 8).
- **A missing key's note is a link.** A run that cannot go on for want of a
  key says so in red in its right panel, "No Google Gemini key is saved -
  add one in Settings → AI", and "Settings → AI" opens that Settings tab
  (`settings-words.tsx` in `src/components/content-app/`; it knows AI, AI
  video, AI writer and YouTube).
- **A run's right panel** says Started in words, "1 hour ago", and the date and
  time after a day (`run-panel.tsx`); the table keeps its short "1h".
- **Run a flow under Add** on a project's Content, after Create video and
  Create carousel ("Run a flow from Add"). Both Run a flows are one popover
  under their button (`run-flow-popover.tsx`): the flows, each with its steps
  and how often it ran, or how many things to fix first. A press starts the
  run at once, with no spinner, as Run does, and opens its steps on the
  project's Flow tab.
- **The left menu** has no Flow link. Content's menu job takes it out of
  every menu once (`item-content-flow`, round `drop-flow`). The old address,
  `/admin/video-flow`, sends you on to the Flow row with the same tab, flow,
  run and step ([old-addresses.md](old-addresses.md)).
- **Each list is read when it shows**, so the Flow row carries no count. The
  builder and a run's steps read their flow or run afresh each time they
  open, so a canvas is never drawn from an older copy
  (`src/components/video-flow/flow-section.tsx`).
- **Flows, middle:** a table of flows, each with its picture before its name,
  with a search box and New flow. The Grid and List icons show the flows as
  picture cards instead, List the first time
  ([project-and-flow-pictures.md](project-and-flow-pictures.md)). One
  click on a row shows the flow on the right, and a double click opens its
  canvas (Tyler, 28 Nov 2026: "clicking on content once opens up the right
  panel and double click goes to the editor"; [one-click-two-clicks.md](one-click-two-clicks.md)).
  Until then a press opened the canvas and a cog the right panel ("Only
  clicking on the settings cog opens the right panel", 14 Nov 2026); the cog
  is gone. A copy button duplicates the flow ("For flow table, add a
  duplicate function"), then the bin deletes it.
- **Flows, right:** the header holds the flow's picture, which a press changes
  and crops ([project-and-flow-pictures.md](project-and-flow-pictures.md)),
  and its name with no node count under it; a click on the name renames the
  flow. Its state is the dot after
  the name, "Ready to run" or "Can't run yet". Details holds its description, its nodes, runs
  and last run. The footer has Edit flow and Run, and a ⋮ with Duplicate and Delete.
- **A flow or run that is gone:** an address naming a deleted flow or run,
  such as the place the dashboard remembered from before it was deleted,
  opens the Flows or Runs table and drops it from the address, rather than
  failing with "Flow not found".
- **Deleting a node** asks "Delete this node?" when it holds a prompt or lines
  to other nodes. An empty one goes at once, and Undo brings either back.
- **A name can't be empty:** the box turns red with "A flow needs a name" or "A
  run needs a name", and the old name comes back when you leave it.
- **Never run** is what a flow with no run says, in the list, its panel and its
  page.
- **Stopping a run** keeps what it made in Media, and the run can't be saved to
  a project after.
- **Change it** empties its box only once the words were sent.
- **Runs, middle:** the shell's table of every run, newest first, with its
  project, how many steps are done, what it has cost, its state, and when it
  started with the time, "Nov 28, 4:08 PM", so two runs of one flow on one day
  can be told apart. The
  Project column names the project alone: the one it was saved into, else
  the one it was started inside, "No project" for one started on the Flow
  row, and "Its project was deleted" (`runProjectWords`). Whether it is saved
  yet is State's and the right panel's to say: the column said "Sample: desk
  workouts, not saved yet", cut to "Sample: desk wor…", and "Not saved yet"
  for a run with no project, until polish batch 16. The column is as wide
  as the name, up to 16rem; the table's narrow preview column (176px with
  its padding) cut the bare name to "Sample: desk wor…" again until 5 Dec
  2026 (`runs-tab.tsx`). A run's right panel
  says it as two rows, Project ("Sample: desk workouts") and Saved to it ("Not
  yet" or "Yes"), as the one line was hard to read (polish batch 13). Its
  "Where it is" card and a flow's Runs card ("Runs · 2", then Last run) use
  the rows every right panel uses, short values beside their labels. Filter has a
  Project row: every project with a run, saved or started from, then No
  project ("Filter runs by project"). A project's Flow tab has no Filter,
  being one project's already. One click shows the run on the right, a
  double click opens its steps page, and its bin deletes it
  ([one-click-two-clicks.md](one-click-two-clicks.md)). Select, in the header or the right-click menu, ticks
  runs to delete together (Tyler, 14 Nov 2026: "add an action col for the
  runs table with mass select"). There is no New button, because a run only
  comes from Run.
- **Runs, right:** the run's name, saved as it is typed ("need ability to
  edit the run like title"), then its state, first in the "Where it is" card
  since under the name it was cut to "Waiting on …", its steps done, project,
  spend and start.
  A run starts with its flow's name; its bell, its files and the video it
  saves are named after the run's name, so a new name applies from then on,
  and a blank one keeps the old. The footer has Open the run, and its ⋮ has
  Delete run.
- **Deleting a project keeps its runs** (Tyler, 28 Nov 2026: "Keep the
  runs"), as deleting a flow does. The run stays in Runs with "Its project
  was deleted", still saved, so Save to a project never opens again; the
  video it saved goes with the project (drizzle/0260 makes `project_id` and
  `started_project_id` ON DELETE SET NULL).
- **Deleting a run** takes its steps with it. The files it made stay in
  Media, its cost stays on the meter, and a video it saved stays in its
  project. A run with a step being made right now is refused ("Stop it, or
  wait for that step to finish"), all or none, so the worker never writes
  into a run that is gone. Its AI picture jobs' rows go with their step
  (`0177` links them with ON DELETE CASCADE).

## The builder

Edit flow flips the middle in place, as Edit page does on Admin → Pages.

- **The nodes panel** sits beside the canvas as an automation's step list
  does: the button that shuts it at its outer edge, then its name, Nodes. It
  lists AI text, AI video, AI thumbnail, AI picture, AI voice and AI music.
  A press on a card only shows
  the node on the right, marked "Not on the canvas yet", where its title and
  prompt can be written first; Add node at the panel's foot puts it on the
  canvas (Tyler, 14 Nov 2026: "clicking on a node should not add it"). The
  card's + adds it in view at once, and dragging drops it where it lands, as
  an automation's step list does. A double-click on its blank space
  shuts it too, and the canvas header's button brings it back. It opens at
  Settings → Styling → Side panels → Automation step list width. Each card's
  line says what the step does on up to two lines ("Writes words from your
  prompt, its boxes and what is connected to it."); cut to one, it read
  "Writes words from your pro…" (polish batch 16).
- **A flow opens at a size its steps can be read at.** A flow keeps the view
  it was left at, and one saved smaller than 75%, such as six steps in a row
  fitted at 34%, opens at 75% on its left-most step instead
  (`readableOnOpen` in `src/lib/video/flow/open-view.ts`, polish batch 16).
  Fit still shows the whole flow. Opening alone saves nothing; the next
  change saves the readable view with it.
- **The canvas header** is shaped as an automation's: an arrow back to the
  Flows table (Tyler, 14 Nov 2026: "add a back button here to go back to the
  table"), the flow's name, whether it is saved, then Run and the ⋮ with
  Duplicate and Delete. Leaving saves any change still waiting. The arrow
  stays in this header, not in a side panel ("move the arrow back to the
  middle panel"). The arrow is the shell's `HeaderBack`, the same one every
  panel header has, and so is the arrow in a run's header.
- **Run** shows no spinner and doesn't grey out while the run starts ("remove
  the loading indicator in the run button"). A second press meanwhile is
  ignored, so it never starts two runs.
- **The canvas** is the shell's automation canvas, drawing Flow's nodes. Drag
  from a node's dot to another node to draw a line.
- **The right panel** shows the picked node. Its first block is Details, one
  block with up to three tabs, and Asks you for is a card of its own under it
  (Tyler, 1 Jan 2027: "Consolidate them into as one blocks with 3 tabs that
  make sense"). Until then Node, What it makes, Guide and Lines were four
  cards. The tabs follow Settings → Styling → Dashboard tabs, and the tab
  picked last is the one the next node opens on.
  - **General:** its title, its prompt (how every video is built at this step),
    "Wait for my OK", "AI suggests each video's prompt", and about what it
    costs. With the second switch on, each run opens the step with an idea
    from the AI for that video's Prompt card. Tyler picked a switch per node
    over always the first step. Under them is **Lines**: what the node reads
    from and hands on to, two lines, so they stay in General.
  - **What it makes** (AI clip, music and sound only): the settings above in
    each node's own words, and "About $… a run". A number is saved when its
    field is left or Enter is pressed, held to its range then.
  - **Guide:** its step's words: Heading, Short line, Explanation, Tip and
    Button.
  - **Asks you for:** the boxes its step asks you for, in order, each with
    the name shown over it on the step and a bin that removes it. The card's
    + adds one, up to six: Text, Video upload, Pick from Media, Video link,
    or Actor or voice. The grip on a box's left drags it up or down (Tyler,
    14 Nov 2026: "i want to drag and drop this"), and the step shows the
    boxes in that order. Only the grip drags, so typing a name never moves a
    box. A run already going keeps the order it started with.
    Each box has a **Can be left empty** switch: on, the step's button works
    with that box empty, the step's card says "Can be left empty", and the
    node gets nothing from it. The Pomodoro starter's "Your scene", on
    Generate video, is one: the clip moves your own picture when you pick
    one, and the scene picture when you don't.
  - **The footer** holds the node's one button: Delete node for a node on the
    canvas, Add node for one only shown from the nodes panel.
- **With no node picked,** the right panel shows the flow's name and
  description in Details, and anything stopping it running in "Before it can
  run".
- **Saving:** every change saves 0.7 seconds after the last one. The header
  says "Not saved yet", "Saving…" or "Saved". A save from an older copy of the
  canvas, such as a second window, is refused and says so, so it never writes
  over the newer one.
- **What stops a flow running**, marked in red on the canvas: no nodes, an AI
  node with an empty prompt, a node in a loop, and a node Flow doesn't know.
  Run stays pressable and says the first of these when pressed.
- **On a phone** the nodes panel is a + in the canvas header.

## The starters

The flows in the table are the templates (Tyler, 14 Nov 2026: "the flows are
the templates"). Each starter (`FLOW_STARTERS` in
`src/lib/video/flow/starter.ts`) is put in a person's Flows table once, the
first time it is read after the starter exists, and is an ordinary flow from
then on: changed, duplicated or deleted. A row per person and starter in
`video_flow_starts` (drizzle/0179) stops a deleted one coming back. New flow
makes a blank canvas, with a name and nothing else; a flow built from another
is a Duplicate of its row. A starter is only nodes and prompts; there is no
code for any kind of video. Tyler, 14 Nov
2026: "We shouldnt be building a node for every video type. The parameters,
data or instructions should just be a prompt Ai can use on existing video
editors tools".

- **Transcript to video** is Tyler's first example in three nodes: AI text
  "Generate a script", which asks for the Transcript and has Wait for my OK
  on, then the AI editor "Make the video", which asks for the Raw video and
  reads the script, then AI thumbnail. Its guide has three steps and Save to a
  project, with the words of Tyler's picture on Generate a script: "Script",
  "How the AI reads your transcript", the explanation, the tip about speaker
  names and timestamps, and the button "Generate script".
- **Pomodoro study video** (`workspace/tasks/flow/02-pomodoro-flow.md`, split
  into steps by `03-each-video-its-own-prompts.md` and
  `04-clip-music-and-ambience-steps.md`) is a three-hour study video like
  Study Pomodoro's "25/5 Pomodoro Timer | Cozy Coffee Shop with lofi", in six
  steps one after another, then Save (Tyler, 25 Nov 2026: "After scene
  picture should be "Generate video" and then "Make the study video" to put
  it all together", and "the sounds (music) should be its own node too so we
  can connect something like suno to it"):
  1. **Scene picture** (AI picture): a calm, cosy place to study with a few
     small things that could move.
  2. **Generate video** (AI clip): the scene, or "Your scene" when he picks a
     picture of his own, made to move by Seedance at 1080p, 8 seconds ending
     on its start so it loops, silent, the camera still (his 14 Nov picks).
  3. **Make the music** (AI music): 6 tracks of 5 minutes of lofi for
     studying, one per focus round.
  4. **Make the ambience** (AI sound): a 30-second loop of whatever the scene
     sounds like, rain or a fire.
  5. **Make the study video** (AI editor): places the clip looping behind
     everything, a ring timer with FOCUS or BREAK and the round, track n in
     round n and no music in the breaks, the ambience all the way, and a
     chime at each change. It makes nothing new.
  6. **Thumbnail** (AI thumbnail): the scene picture, STUDY POMODORO and the
     25/05 ring, in Fredoka.

  The prompts say how every video of the channel is built and name no
  scene; every step but the study video has "AI suggests each video's
  prompt" on, so each run's scene, what moves, the mood and the ambience
  are that run's ideas. The clip, the music and the ambience show their
  price first and wait for OK once made; the study video waits for OK once
  laid. The clip hands on the picture it moved, so the thumbnail uses
  whichever scene the video used.

Every starter's prompts are a start meant to be rewritten. The Pomodoro
starter named one café until 25 Nov 2026, so every video of the channel came
out as that café; runs started before then keep that copy.

## A run

- **Run** starts the run at once and the middle flips to its stepped guide.
  On the Flow row the run has no project. Inside a project, from its Flow tab
  or Run a flow under Add, the run remembers the project it was started from
  (`started_project_id`): it lists on that project's Flow tab, Save starts on
  that project, and its AI calls count against that project from the first
  step (below). Nothing goes into a project until the guide's last step
  (Tyler, 14 Nov 2026: "Flow should not create draft until it is saved", then
  of the project box: "this should be removed. its the last step").
- **Before it is saved,** AI video keeps its cut on the run, and AI
  thumbnail makes its picture from a frame of that cut. Uploads and the
  files the AI makes are in your Media, on no project's shelf yet.
- **Save to a project,** the last step, opens only once every step before it
  is done (Tyler, 14 Nov 2026: "why am i able to save a project if the steps
  are not done?"). Until then its panel says which steps are still to do and
  has no button, and the server refuses an early save: "Finish every step
  first; saving into a project is the last step." Once open, the middle lists what gets saved
  (the video, the files, the thumbnail), and the right panel has the Project
  box and Save to project at its foot. The box starts on the project the run
  was started from, while that project is still there ("Save picks this
  project"), and can pick another. With no project at all it says to make
  one with New project on the Projects dashboard, linked. Saving makes the project's video from
  the cut, named after the flow, puts every file the run was given or made
  on the project's Media shelf, and puts each AI thumbnail on the video's
  Thumbnail board. A run is saved once. After that, a step made again writes
  into that project.
- **The stepped guide** takes the middle, in the shape of Tyler's picture:
  - **Header:** an arrow back, the flow's name, the run's state in grey,
    then "0 of 4 done" and a bar of one piece a step, then the ⋮ with Open
    the video and Stop the run. Stop asks first. On the Flow row the arrow
    goes back to the flow's canvas (Tyler, 14 Nov 2026: "Add arrow to go back
    to canvas"), and the Runs tab goes back to the Runs table; a run whose
    flow was deleted has no arrow there. On a project's Flow tab the arrow
    goes back to the project's runs.
  - **When it can't check on the run,** a line under the header says "Content
    can't check on this run right now. It is still trying." It comes after
    three failed checks in a row, 3 seconds apart, so one blip shows nothing,
    and goes at the next answer (`use-run-checks.ts`; Tyler, 19 Dec 2026,
    picking "A Flow run says when it loses contact").
  - **Down the left,** on a light grey of its own ("Add light gray bg"):
    every step, numbered and joined by a line in a darker grey of its own
    that doesn't follow Settings → Styling's divider lines ("unwire the
    border to the styling settings and make the border darker"), each with its title and under it
    this video's words for the step once it has some, else what it asks you
    for, else its prompt, turning a darker grey while pointed at ("add gray hover
    effect"), with Save to a project last. A done step's number is a tick. A
    press opens the step.
  - **The step:** "Step 1/3", its Heading (or its title) in big words, its
    Short line, then a card in a grey frame, its Explanation, and Previous
    and Next.
  - **The card** shows what the step reads until the AI makes it: the
    transcript as it is typed on the right, one row a line, with its time,
    the speaker's name in blue and the words, and "4 lines · 48 words"
    beside its name. Until words are typed, it is "What it reads": first
    "This video" with the Prompt card's words as they are typed ("Writing an
    idea…" while the AI writes one), then what the steps before it made,
    then each box
    by name with what it holds, shown as itself (Tyler, 14 Nov 2026: "this
    shouldnt just say filled in. actually show the video thumbnail and
    playable"). Words show their first three lines and a link shows the
    link. Files show as tiles, two to a row when there is room, each naming
    its file in the app's tooltip on hover: a video
    plays in place, its first frame its thumbnail; a picture shows; a sound
    has a player. A video tile works as the editor's do ("it should work
    like how video editor works"): it plays the smooth 720p copy once that
    is made, the original only until then, and reads only the start of it,
    for its length and first frame, until it is played. The files are read by id from your own Media, so a reload
    shows them too. Once made, the card shows what it made as lines, as the
    tiles of the files it made (an AI picture shows the picture, music a
    player), or a button that opens the video. A made file's name keeps its
    accents and other letters, so a picture called "Café window" is saved as
    "Café window.jpg". Last comes "How every video is built", the node's
    prompt in grey.
- **What makes a step:** each node is one step, and its boxes are on it.
- **The right panel** is the step: its icon and title, then "Step 1 of 3 ·
  Enter the details", the words saying what it wants now. Its body is the
  shell's folding cards (Tyler, 14 Nov 2026: "the run page right panel needs
  collapsible cards ui"), each folded or open as last left in this browser:
  "This step" when there is something to say (what it waits on, that it is
  being made, why it failed, what it made), then the made words while it
  waits for an OK, then one card per box named after the box, then Tip. The
  Save step's Project box is a card too.
  - **The Prompt card** ("Prompt · This video") is on every AI step, above
    its boxes, and under what it made once it is made (Tyler, 25 Nov 2026,
    picked "Right panel card"). It holds this video's words for the step;
    the step's button, Make it again and Try again send them with the
    node's prompt, under "How every video of this channel is built" and
    "This video", so the AI can tell them apart. Left empty, the node's
    prompt goes alone, exactly as typed. The words are kept on the run's
    step, so a reload shows what was last sent or suggested; words typed
    and never sent are kept only while the page is open. Being made, or in
    a stopped run, the card can't change.
  - **The AI's idea.** With the node's switch on, the AI writes the card's
    words as soon as the step opens: at once for a step nothing feeds, and
    for a step that reads another once that one is made, whichever step is
    showing. "Writing an idea…" shows meanwhile, then the words and "The
    AI's idea. Change anything." It is sent the flow's name and
    description, the node's prompt and what the steps before it chose for
    this video (their Prompt words, a picture's "Last change:" words, and
    words they made), so step 2 builds on step 1's scene. The writer reads
    words, not pixels. A step nothing feeds is also sent the same step's
    words from the flow's 20 newest earlier videos and told to pick
    something clearly different (Tyler picked "Avoid earlier scenes"). A
    step asks once: a reload or a second tab doesn't pay again, and a failed
    idea shows its reason under the card and waits for New idea. A run with a
    project, saved or started from, also sends the writer the project's
    description, as "The project this video is for" (Tyler, 28 Nov 2026:
    "Only the idea writer"). No AI node is sent it: a node does only what its
    prompt says.
  - **New idea** (Tyler picked "'New idea' button") asks for another idea,
    its price on hover. Over words you wrote, it asks first: "Replace your
    words?". Each idea is a call on the meter, counted in the step's cost.
  - **A step made again drops the ideas after it.** Make it again or Change
    it on a step sends the steps after it back to waiting, and any of their
    words the AI wrote and nobody changed are dropped and written afresh
    from the new result. Words you wrote stay.
  - **Before it is made:** its boxes (the Transcript, an upload, a Media
    pick, a link, an actor or voice), then its Tip, and its one
    button at the foot, such as "Generate script". The button sends what is
    in the boxes, and an empty or wrong box stops it, saying which by name
    ("Transcript: paste some text first."). Otherwise the boxes are kept on
    the step and the AI makes it. Once made, the boxes show what they held. An upload goes in through its own button
    in the box, through the app's upload line, so a big upload carries on in
    the corner if you move to another page.
  - **While it waits on another step** (Make the video on the script), its
    boxes can be filled in, and the button comes once that step is done.
  - **Being made:** "Being made…" on the button; the page asks again every 3
    seconds.
  - **Needs your OK:** what the AI made, its words editable. "OK" goes on,
    "Save and OK" sends the edited words to the next steps instead, and Make
    it again asks the AI once more.
  - **Failed:** the reason, and Try again. **Done:** what it made, and Make
    it again.
  - **A made file shows as itself** in the panel too (Tyler, 25 Nov 2026:
    "image need to show up here as well"): a picture fills the card, music
    has a player. A card with words in it is only for a step that made words.
  - **Pictures open full size.** A picture in the middle's card fills the
    card's width at its own shape, and a press on any Flow picture opens it
    in a window as large as the screen allows (Tyler, 25 Nov 2026: "It
    should fill the box and if I click on it, it should open fullsize in a
    modal").
  - **A step shows what it is sent from earlier steps** (Tyler, 25 Nov 2026:
    "how come step 2 doesnt include the generated image?"). Make the study
    video reads the scene picture, so its card has "From Scene picture" with
    the picture above Your scene, and the right panel has the same as a
    card. Only files show this way; words from an earlier step are named in
    "It also reads what … made".
  - **AI pictures are 2K** (Tyler, 25 Nov 2026), about 2752x1536 for 16:9,
    sharp on a full-screen 1080p video. Google's default is 1K (1376x768).
    A 2K picture is billed as one and a half 1K pictures, because Google
    counts 1,680 tokens for it against 1,120. At 6.7¢ a 1K picture that is
    10¢, and the meter and the estimate both say so. Nano Banana 2 can also
    make 4K; Nano Banana (2.5) makes 1K only, so it is never asked for a
    size. `FLOW_PICTURE_SIZE` in `src/lib/video/asset-factories.ts` holds
    the size.
  - **Change it on a clip** works as on a picture (Tyler picked "'Change it'
    box on the clip"): the typed words are added to what moves and the clip
    is made again from the same picture, after its price is OK'd again.
  - **Videos open full size** too: a video tile plays where it is, and its
    corner button opens it in the same window as a picture, playing on a
    loop.
  - **Change the image.** Under a made AI picture, above Make it again, is
    a box to type a change into, as to a chat (Tyler, 25 Nov 2026: "I need
    to be able to adjust to image with an ai chatbox here"). Enter sends it
    and Shift and Enter starts a new line. The send arrow is never greyed
    while the box is empty: pressed then, it says "Type what to change in the
    image first." (Polish/14 Part 30). The AI makes a new picture from
    the one shown plus the words, keeping the rest, at the price of one
    picture. The steps after it go back to waiting, as on Make it again,
    because they read the old picture. The card says "Last change:" with the
    words. Make it again goes back to the node's own prompt. The old
    picture stays in Media.
- **The order:** a node waits until every node with a line into it is done.
  Two nodes ready together go left to right, then top to bottom, as the
  canvas shows them.
- **Make it again and Try again** make the step again with what its boxes
  held, and send every step after it back to waiting. A step after it keeps
  its boxes, so it opens already filled in. A step after it that the
  worker is making at that moment is sent back too: what it makes from the
  old result is dropped when it finishes, never saved over the step.
- **Closing the tab never stops a run.** A background worker, `video-flow`,
  makes the queued AI steps every 15 seconds. The page asks for news every 3
  seconds while a step is being made. It stops asking once the run waits on
  you or has finished.
- **The bell rings** when a run finishes, fails, or was working and now waits
  on you. A run that waits straight after Run is pressed doesn't ring, because
  you are looking at it.
- **A run keeps its own copy of the flow**, so editing or deleting the flow
  never changes a run already going. Deleting a flow keeps its runs.

## What a node can ask you for

A node reads its own boxes first, each under its name, then what each line
into it brought.

- **Text:** the words you paste.
- **Video upload:** one video of yours. It goes on the project's Media shelf
  once the run is saved.
- **Pick from Media:** one or more files you tick, put on the project's Media
  shelf once the run is saved. On the step the card has tabs for Videos,
  Pictures and Sounds, each with how many it has (Tyler, 14 Nov 2026: "the
  files card should be seperated by tabs"), in the style Settings → Styling
  picks for dashboard tabs. Underline tabs sit in a row shaped as a panel
  header, straight under the card's heading and its full width, with the
  line on its bottom edge. A tab shows 15 files and Load more adds 15 more
  ("add a cap of 15 items and a load more button"). The files are laid out
  as the editor's Media panel ("this should show the images we already
  have in video editor", "load it in masonary style"): pictures and videos
  in two columns, each tile its own shape, a video's tile its first frame
  read from the smooth copy; sounds in an even two-column grid of small
  cards with their names. The editor's tick sits in a tile's corner and a
  ring shows it is picked. The editor's own list needs a project, which a
  run has none of until it is saved, so Flow reads the page of Media itself
  and then each file as the editor does. The search covers all
  three, and a tick stays when another tab is opened.
- **Video link:** a YouTube, TikTok or Instagram link. Only a link the
  download recognises is taken. When the step is made, the video is
  downloaded into Media and what is said in it written down, and the node
  reads both.
- **Actor or voice:** an actor of yours, a voice from the voice list, or
  both. AI picture sends the actor's main picture with the prompt. AI voice
  reads with the voice.
- **A flow from before nodes held their boxes** shows its Paste text, Upload
  and other asking nodes as nodes Flow doesn't know, marked in red, and Run
  refuses it until they are deleted and their boxes added to the node they
  fed. Steps of such a node in an older run say "From an older Flow".

## What each node does

- **AI text:** one ask of whichever AI writes words on Settings → AI
  (`writing-with-ai.md`), metered as `flow_text`.
- **AI editor** (stored as `ai-video`, its name until 14 Nov 2026): builds
  the video with the editor's own tools as its prompt says
  (`src/lib/video/flow/editor-actions.ts`). Its pictures and sounds are
  named for the AI (P1…, S1…) and its footage too (F1…). A clip from an AI
  clip step is a finished moving clip (C1…): never written down as footage
  and never made to move again, only placed. Each file in its list says
  which step made it ("S7: sound …, from Make the ambience"), so the prompt
  can tell the music from the ambience. It answers with
  `actions`: make a picture move (`animate_picture`, a loop when it ends on
  its start, as Make it move does), make music (`make_music`) or a sound
  (`make_sound`, looping or not), place a file for a stretch as background,
  overlay, music, ambience or effects (looping, or blending its repeats),
  text, a timer, a starter sound, a marker, and `repeat` for rounds and sets,
  with `{n}` and `{n%K}` in its words. An answer it can't use (a file it
  doesn't have, a time back to front, an id twice) is sent back to the AI
  once with what was wrong. Its lanes are laid by role, words and timers on
  top, and none ducks, so rain never pulls the music down.
  - **Plan, OK, then make:** with Wait for my OK on, the AI editor stops
    after planning, before anything is paid for: the step shows "The plan",
    each thing it makes with its price and what it lays, and its button
    reads "OK, make it · about $…" (Tyler picked "Show plan, wait for OK").
    Make it again asks for a new plan. After OK it doesn't wait again.
  - **One paid thing a pass:** it makes each track, sound and loop on its
    own pass of the worker and writes each one down on the step as soon as it
    is paid for (`state`, drizzle/0178), so Try again carries on from where it
    stopped and never pays twice; Make it again starts from nothing. A moving
    picture is made by the AI video worker; the step looks again every 20
    seconds, saying so. The whole plan's price is checked against the
    month's allowance before the first thing is made.
  - **Cutting footage** is what AI video did: the AI is sent the prompt,
    every text in its boxes or connected to it, and what is said in each of
    its videos. The words come as timed lines, a new
  line at every pause longer than 0.7 seconds. The AI answers with stretches
  of those files, in the order they should play, and whether to add captions.
  The app cuts each stretch at the edges of the words in it, lays them end to
  end on the run's video (which goes into the project at that moment), and puts the captions on a lane above them, in the
  look from the ⋮ of Projects, under Captions. The words come from saved transcripts when
  there are some (`saved-transcripts.md`), otherwise they are written down
  first. A big upload whose smooth copy isn't made yet makes the step wait and
  look again every minute, saying why (`big-files.md`).
- **AI picture:** one picture from the prompt, the shape of the run's video;
  before there is one, the shape its prompt says (16:9, wide, landscape;
  9:16, tall, portrait; square), else the run's,
  with any connected pictures or actor as references. It lands in Media.
- **AI voice:** every connected text read aloud, in the picked voice or the
  usual voice from the Read a script with AI window. It lands in Voices and
  Media.
- **AI clip** (task 04): the first picture in its boxes or connected to it,
  made to move by the editor's Make it move (`moving-stills.ts`). Its
  settings, in the builder's "What it makes" card: the video model, quality,
  length (4, 6 or 8 seconds), "Ends on its start" (a loop with no join, only
  on Seedance and Wan, so Run refuses a looping clip on Google) and "With
  sound" (only Seedance can switch sound off). What moves is the step's
  prompt, this video's words first. The AI video worker makes it and the
  step looks again every 20 seconds. It hands on the clip, its length, and
  the picture it moved.
- **AI music:** the prompt is the mood, this video's words first, cut to the
  300 characters the music tool takes. Its settings: Service (ElevenLabs; a
  pick so Suno can join once it has an API that can be relied on: as of
  July 2026 it only had a small invite-only partner programme), how many
  tracks (up to 12) and how long each (3 to 300 seconds). Each track is
  told "Track 3 of 6, a little different from the others". It makes one
  track a pass and writes each down as soon as it is paid for, so Try again
  never pays twice. It no longer needs the run saved or a video laid.
- **AI sound** (task 04): one ElevenLabs sound effect from the prompt, 0.5 to
  30 seconds, looping or not (`ai-sound-effects.md`), such as the ambience
  under a whole video.
- **Price first.** AI clip, music and sound always say what they will make
  and what it costs, in "What it will make", and wait for "OK, make it ·
  about $…" before paying (Tyler picked "Show the price first"). That OK is
  only for the price: with Wait for my OK on, the step stops again once made
  so the clip can be watched or the tracks heard. The Prompt card's words at
  OK are the ones used, so an edit made while the price shows counts. A clip
  the video model refuses fails with its reason; Try again starts a new clip
  without asking the price again.
- **AI thumbnail:** follows its prompt (`thumbnail-answer.ts`). The AI
  answers with the picture under it (a connected picture by name, or a
  moment of the run's video), an optional AI change to that picture, a shade
  at the top or bottom, and the words (font, size, colour, where) and rings
  over it, laid with the Thumbnail board's own layers, a ring a true circle.
  A preview is drawn into Media for the step. A saved run's video gets it on
  its Thumbnail board at once; otherwise saving the run puts it there, as the
  step laid it (`thumbnails.md`).

## What it costs

- **In the builder** an AI node shows "From about …". The guesses behind it
  are a 4,000-character prompt for the writer, a minute of music, and 1,000
  characters read aloud (`src/lib/video/flow/estimates.ts`).
- **On the steps page** each AI step shows its price worked out from what was
  really sent, then what the meter recorded for it. The meter rows carry the
  step's id, so a step's cost is exactly its own calls.
- **AI clip, music and sound** cost what their settings say: the Pomodoro's
  clip about 47¢ (8 seconds of Seedance at 1080p), its music about $9.00
  (6 tracks × 5 minutes × 30¢ a minute), its ambience about 6¢.
- **An idea for a Prompt card** is one call to the writer, a fraction of a
  cent (worked out for a 3,000-character request and a 300-token answer),
  shown on New idea's hover.
- **The stops** are the month's AI allowance, the AI spend cap of the run's
  project and, once the run has its video, that video's own spend limit
  (Tyler, 14 Nov 2026: "No, project's limit is enough"). The run's project is
  the one it is saved into, else the one it was started from
  (`flowRunSpendProject` in `runs.ts`), so a run started inside a project is
  held to that project's cap from its first step: every AI call writes the
  project on its meter row, and the worker refuses a step once the project's
  month has reached its cap, with the cap's own words ("… has used its $20
  of AI this month. Raise the cap in the project's ⋮, under AI spend cap.").
  A run started on the Flow row has no project's cap until it is saved. AI
  music's cost is its known price, because its meter row is kept by the
  music tool.
- **An AI clip's meter row has no project before Save.** The AI video worker
  writes it from the clip's own row, which stays without a project until the
  run is saved so the clip never shows in the project's editor early. The
  cap still holds the step: it is checked before the clip is paid for. A
  pass that only looks again at a clip or loop already paid for is never
  stopped by the cap, so a project reaching its cap mid-clip never throws
  away a clip it bought (`flowStepAwaitsPaidWork` in `run-shape.ts`).

## Where it is kept

`drizzle/0173_video_flows.sql`, `drizzle/0175_video_flow_pages.sql` for the
left page Flow no longer shows, and `drizzle/0260_video_flow_runs_in_projects.sql`
for runs inside projects:

- `video_flows`: one row per flow, the person's own. It holds the canvas as
  the shell's automation graph, holding Flow's node kinds, and a version that
  goes up with every save.
- `video_flow_starts`: when the starter was made.
- `video_flow_runs`: a run, with its copy of the graph, the project it was
  saved into (`project_id`), the project it was started from
  (`started_project_id`), when it was saved (`saved_at`), the video it added,
  its state, and a lease so one worker makes its steps.
- `video_flow_pages`: the left page of Flow's old dashboard. Nothing reads it
  since 28 Nov 2026; its rows are kept.
- `video_flow_run_steps`: one row per node of a run, with its state, what you
  gave it, what it made, what the AI was sent, the estimate, the cost, the
  reason it failed, a wake time and note for a step waiting on an upload,
  and what a step making several paid things remembers between the worker's
  passes: its plan, whether it was OK'd, and each file made
  (`state`, drizzle/0178). `video_prompt` holds this video's Prompt card
  words and `video_prompt_from_ai` whether they are the AI's idea as it
  wrote them (drizzle/0186).
- `video_ai_generations.flow_step_id` (drizzle/0177): the Flow step a
  moving picture was made for, before the run has a project.

## How it is built

- **Flow's nodes on the shell's canvas:** the canvas reads a node's name, icon
  and ports from the automation node list. So Flow's kinds are declared under
  `automations.nodes` in `src/app/options.ts` with no palette entry
  (`src/lib/video/flow/node-kinds.ts`). They never show in
  `/admin/automations`, and the automation engine has no executor for them. A
  test checks the first.
- **Its own runner:** the automation engine walks one chain, can't wait for two
  nodes, can't ask a person for a file, and expects steps under five minutes.
  So Flow runs its own nodes (`src/server/video/flow/`).
- **Code:** the screens are in `src/components/video-flow/`, the rules and
  shapes in `src/lib/video/flow/`, and the server functions in
  `src/lib/api/video/flow.ts`. The Flow row is `flow-section.tsx`, drawn by
  the Projects dashboard; a project's Flow tab is its `FlowProjectPane`,
  drawn by `network-panes.tsx`. The screens ask `flow-place.tsx` where an
  address leads and what to read again after a change, so the same tables,
  builder and steps page work in both places (`src/lib/video/flow/flow-place.ts`).
  `src/routes/_authenticated/admin/video-flow.tsx` only sends the old address on.

## What has not been run

- **No AI step has finished locally.** The local Gemini key is a free key, and
  on 14 Nov 2026 it refused the first AI text step with HTTP 429. The failure,
  its bell and Try again were seen in a real browser. AI text, AI video's cut
  with captions, Wait for my OK with an edited script, Make it again and Try
  again pass in tests with a stand-in AI.
- **AI picture, AI voice, AI music, AI thumbnail, the AI editor's making
  and the Video link box** call the same tools the editor uses, but none has
  been run end to end in a flow with real keys. The AI editor's plan, OK,
  making one thing a pass, Try again never paying twice, and laying a
  2-round Pomodoro pass in tests with stand-ins for the AI and ElevenLabs.
- **A real upload through a Video upload box** was not tried in the browser.
- **No AI idea has been written locally.** The writer picked in Settings → AI
  is OpenAI, and on 25 Nov 2026 OpenAI refused every call with "You have no
  credits remaining" (every Flow writer call since 14 Nov had failed the same
  way). The card showed "OpenAI has no credit left on this key…" and kept the
  typed words, in a real browser. The ideas, Avoid earlier scenes, New idea,
  dropping ideas after a step made again and sending both prompts pass in
  tests with a stand-in writer.
- **drizzle/0186 is owed on live**, with the other Flow tables.
- **No real clip, music or ambience has been made by a Flow step.** Each
  step's price first, OK, waiting on the clip, Change it on a clip, six
  tracks one a pass, the ambience, and the study video placing them without
  making anything pass in tests with stand-in makers. In a real browser:
  the builder's settings and prices, the new nodes in the nodes panel, and a
  new Pomodoro run's seven steps up to Generate video.
