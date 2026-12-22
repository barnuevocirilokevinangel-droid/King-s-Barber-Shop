import { endpoint, auth } from '../server/access.js';
export default endpoint(['GET', 'POST'], auth);
