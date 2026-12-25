# X-Ray

Take a photo of an object and see what is probably inside it, as a 3D exploded view with labelled parts.

X-Ray is a Claude artifact that you install as a Mac app. It is plain JavaScript and CSS, with no build step.

## What it does

- Turn the model, take it apart with a slider, or cut it open.
- Comes with a film camera, a watch, headphones and a moka pot.
- Answers questions about the object in English or Bulgarian.
- Keeps the objects you make.

## Install

You need a Mac with the Claude desktop app. Nothing else is needed.

1. Download this repo with **Code > Download ZIP**.
2. In the Claude desktop app, attach the zip and ask:

   > Create an artifact from the files in this zip, exactly as they are, titled X-Ray. Declare the capabilities desktop, sample with images, camera, db and user.

3. Open the artifact and click **Install App**.

## Before you install

- X-Ray asks for no special access to your Mac, only the camera if you take a photo in the app.
- Your photo is sent to Claude to build the model. X-Ray does not save the photo.
- The inside of an object is a guess by Claude. Do not use it as a repair manual.

## Look at it in a browser

In this folder, run:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. The built-in objects work there. Making a new one needs Claude.

## Credits

- Fonts: Oswald, Onest and IBM Plex Mono, under the SIL Open Font License. See `ds/fonts/LICENSES.txt`.
- Look: the [Cutaway design system](https://github.com/Yoshitd/cutaway-design-system).
- Bundled libraries: three.js. See `THIRD-PARTY-NOTICES.txt`.

## Licence

MIT. See `LICENSE`. The fonts and the bundled libraries keep their own licences. See `ds/fonts/LICENSES.txt` and `THIRD-PARTY-NOTICES.txt`.
