import type { APIRoute } from 'astro';
import { buildHome } from '../../shell/home';

/** The shell's home directory, fetched by the /shell page when it boots. */
export const GET: APIRoute = async () => Response.json(await buildHome());
