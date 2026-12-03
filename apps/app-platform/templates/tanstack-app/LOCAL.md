# Run the generated App Platform app

Use Node.js 22.12 or later. Run `npm ci`, `npm run build`, and `npm start`, then open [App Platform](http://platform.ogentic.localhost:5194/).

For the IDE, start the Ogentic workbench with `npm run ide:up` from the Ogentic checkout. Run `npm run ide:up` here to start the pilot gateway. The app and gateway use loopback ports 5194 and 4175. Use the hostname above to match the gateway's allowed parent origin.

Export a saved App graph from the App Platform editor. From the source repository, run `bun apps/app-platform/scripts/generate-ui-app.ts /absolute/path/to/app-graph.json /absolute/path/to/this/workspace`. Rebuild and restart to see the new design. Generation reports a conflict if the graph output file has manual edits.
