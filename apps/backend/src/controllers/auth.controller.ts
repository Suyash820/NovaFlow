import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { authService } from '../services/auth.service.js';

const COOKIE_NAME = 'refreshToken';

export async function register(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const result = await authService.register({
      email: req.body.email,
      passwordHash: req.body.password,
      firstName: req.body.firstName,
      lastName: req.body.lastName,
    });
    return res.status(201).json({
      status: 'success',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const result = await authService.login(
      {
        email: req.body.email,
        passwordHash: req.body.password,
      },
      req.ip || 'unknown',
      req.headers['user-agent'] || 'unknown'
    );

    res.cookie(COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      status: 'success',
      data: {
        accessToken: result.accessToken,
        user: result.user,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function refresh(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const rawRefreshToken = req.cookies[COOKIE_NAME];
    if (!rawRefreshToken) {
      return res.status(400).json({ status: 'error', message: 'Refresh token cookie is missing' });
    }

    const result = await authService.refresh(
      rawRefreshToken,
      req.ip || 'unknown',
      req.headers['user-agent'] || 'unknown'
    );

    res.cookie(COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      status: 'success',
      data: {
        accessToken: result.accessToken,
      },
    });
  } catch (error) {
    res.clearCookie(COOKIE_NAME);
    next(error);
  }
}

export async function logout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const rawRefreshToken = req.cookies[COOKIE_NAME];
    await authService.logout(rawRefreshToken);

    res.clearCookie(COOKIE_NAME);

    return res.json({
      status: 'success',
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
}
