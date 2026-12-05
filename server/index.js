// Local development server entry point.
// On Vercel, api/index.js is used instead.
import app from './app.js';

const port = Number(process.env.PORT || 3001);
app.listen(port, () => console.log(`COOPTRACK API listening on http://localhost:${port}`));
