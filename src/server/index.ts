import type { Express } from 'express';
import { createCurveSniperRouter, type RouteDeps } from './routes.js';

export function attachCurveSniperRoutes(app: Express, deps: RouteDeps): void {
  app.use('/', createCurveSniperRouter(deps));
}
