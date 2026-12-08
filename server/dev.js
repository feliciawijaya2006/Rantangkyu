import 'dotenv/config';
import app from './app.js';
const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`API siap di http://localhost:${port}`));
