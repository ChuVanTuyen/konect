import 'dotenv/config';
import { loadConfig } from './config.js';
import { openDatabase } from './database.js';
import { createAuth, signupSchema } from './modules/auth.js';

const config = loadConfig();
const input = signupSchema.parse({
  email: process.env.ADMIN_EMAIL,
  displayName: process.env.ADMIN_DISPLAY_NAME,
  password: process.env.ADMIN_PASSWORD,
});
const database = openDatabase(config.databasePath);
try {
  const user = await createAuth(database, config.sessionTtlHours).createUser(input, 'admin');
  console.log(JSON.stringify({ event: 'admin_created', id: user.id, email: user.email }));
} finally {
  database.close();
}
