import type { NextFunction, Request, Response } from 'express';
import { AuthError, loginUser, registerUser } from '../services/authService.js';

function handleControllerError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof AuthError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  next(err);
}

export async function registerController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { name, email, password } = req.body ?? {};
    const result = await registerUser({ name, email, password });
    res.status(201).json(result);
  } catch (err) {
    handleControllerError(err, res, next);
  }
}

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password } = req.body ?? {};
    const result = await loginUser({ email, password });
    res.status(200).json(result);
  } catch (err) {
    handleControllerError(err, res, next);
  }
}