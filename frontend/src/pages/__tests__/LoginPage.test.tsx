import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LoginPage } from '../LoginPage';

describe('LoginPage (TDD Red)', () => {
  const mockOnSuccess = vi.fn();
  const mockOnSwitchToRegister = vi.fn();
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('renders accessible email, password inputs, submit button, and register switch control', () => {
    render(
      <LoginPage
        onSuccess={mockOnSuccess}
        onSwitchToRegister={mockOnSwitchToRegister}
      />
    );

    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/password/i);
    const submitButton = screen.getByRole('button', {
      name: /log in|sign in/i,
    });
    const switchButton = screen.getByRole('button', {
      name: /register|sign up|create an account/i,
    });

    expect(emailInput).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('type', 'email');
    expect(passwordInput).toBeInTheDocument();
    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(submitButton).toBeEnabled();
    expect(switchButton).toBeInTheDocument();
  });

  it('triggers view switch callback when user clicks the register link/button', async () => {
    const user = userEvent.setup();
    render(
      <LoginPage
        onSuccess={mockOnSuccess}
        onSwitchToRegister={mockOnSwitchToRegister}
      />
    );

    const switchButton = screen.getByRole('button', {
      name: /register|sign up|create an account/i,
    });
    await user.click(switchButton);

    expect(mockOnSwitchToRegister).toHaveBeenCalledTimes(1);
  });

  it('shows validation error banners for empty email or password without calling POST /api/auth/login', async () => {
    const user = userEvent.setup();
    render(<LoginPage onSuccess={mockOnSuccess} />);

    await user.click(screen.getByRole('button', { name: /log in|sign in/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/email.*required|valid email/i);
    expect(alert).toHaveTextContent(/password.*required/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shows validation error banner for malformed email without sending network request', async () => {
    const user = userEvent.setup();
    render(<LoginPage onSuccess={mockOnSuccess} />);

    await user.type(screen.getByLabelText(/email/i), 'invalid-email@');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: /log in|sign in/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/valid email/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('disables submit button while login request is in-flight', async () => {
    const user = userEvent.setup();
    let resolveRequest!: (value: Response) => void;
    fetchSpy.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveRequest = resolve;
      })
    );

    render(<LoginPage onSuccess={mockOnSuccess} />);

    await user.type(screen.getByLabelText(/email/i), 'attendee@example.com');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');

    const submitButton = screen.getByRole('button', {
      name: /log in|sign in/i,
    });
    await user.click(submitButton);

    expect(submitButton).toBeDisabled();

    resolveRequest(
      new Response(
        JSON.stringify({
          token: 'jwt-token-456',
          user: { id: 'usr_1', email: 'attendee@example.com' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await waitFor(() => expect(submitButton).toBeEnabled());
  });

  it('submits valid credentials to POST /api/auth/login and invokes onSuccess cleanly', async () => {
    const user = userEvent.setup();
    const authPayload = {
      token: 'jwt-token-456',
      user: { id: 'usr_1', email: 'attendee@example.com' },
    };

    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify(authPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    render(<LoginPage onSuccess={mockOnSuccess} />);

    await user.type(screen.getByLabelText(/email/i), 'attendee@example.com');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: /log in|sign in/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/auth/login',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            email: 'attendee@example.com',
            password: 'StrongPass123!',
          }),
        })
      );
    });

    expect(mockOnSuccess).toHaveBeenCalledWith(authPayload);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    {
      status: 400,
      serverBody: {
        message: 'Invalid request payload.',
        stack: 'BadRequestError: malformed body\n    at AuthController.login (/app/src/auth.ts:19:5)',
      },
      expectedText: /invalid request payload/i,
    },
    {
      status: 401,
      serverBody: {
        message: 'Invalid email or password.',
        stack: 'UnauthorizedError: hash mismatch\n    at AuthService.verify (/app/src/service.ts:64:15)',
      },
      expectedText: /invalid email or password/i,
    },
  ])(
    'renders clear error banner for HTTP $status without raw stack traces',
    async ({ status, serverBody, expectedText }) => {
      const user = userEvent.setup();
      fetchSpy.mockResolvedValue(
        new Response(JSON.stringify(serverBody), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      render(<LoginPage onSuccess={mockOnSuccess} />);

      await user.type(screen.getByLabelText(/email/i), 'attendee@example.com');
      await user.type(screen.getByLabelText(/password/i), 'WrongPassword!');
      await user.click(screen.getByRole('button', { name: /log in|sign in/i }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(expectedText);
      expect(alert.textContent).not.toMatch(/at\s+\w+\./i);
      expect(alert.textContent).not.toContain('/app/src/');
      expect(mockOnSuccess).not.toHaveBeenCalled();
    }
  );
});