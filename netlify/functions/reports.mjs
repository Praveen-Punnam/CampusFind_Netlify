import { getDatabase } from '@netlify/database';
import { createHandler } from '../../src/api.mjs';
const query = (statement, args) => getDatabase().sql.unsafe(statement,args);
export default createHandler(query);
