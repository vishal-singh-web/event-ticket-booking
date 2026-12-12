import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RegisterPage } from '../RegisterPage';

describe('RegisterPage (TDD Red)', () => {
  const mockOnSuccess = vi.fn();
  const mockOnSwitchToLogin = vi.fn();
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('renders accessible email, password inputs, submit button, and login switch control', () => {
    render(
      <RegisterPage
        onSuccess={mockOnSuccess}
        onSwitchToLogin={mockOnSwitchToLogin}
      />
    );

    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/password/i);
    const submitButton = screen.getByRole('button', {
      name: /register|sign up|create account/i,
    });
    const switchButton = screen.getByRole('button', {
      name: /log in|sign in|already have an account/i,
    });

    expect(emailInput).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('type', 'email');
    expect(passwordInput).toBeInTheDocument();
    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(submitButton).toBeEnabled();
    expect(switchButton).toBeInTheDocument();
  });

  it('triggers view switch callback when user clicks the login link/button', async () => {
    const user = userEvent.setup();
    render(
      <RegisterPage
        onSuccess={mockOnSuccess}
        onSwitchToLogin={mockOnSwitchToLogin}
      />
    );

    const switchButton = screen.getByRole('button', {
      name: /log in|sign in|already have an account/i,
    });
    await user.click(switchButton);

    expect(mockOnSwitchToLogin).toHaveBeenCalledTimes(1);
  });

  it('shows validation error banners for empty fields and prevents POST /api/auth/register', async () => {
    const user = userEvent.setup();
    render(<RegisterPage onSuccess={mockOnSuccess} />);

    await user.click(
      screen.getByRole('button', { name: /register|sign up|create account/i })
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/email.*required|valid email/i);
    expect(alert).toHaveTextContent(/password.*required/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shows validation error banner for invalid email format without sending network request', async () => {
    const user = userEvent.setup();
    render(<RegisterPage onSuccess={mockOnSuccess} />);

    await user.type(screen.getByLabelText(/email/i), 'not-an-email');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');
    await user.click(
      screen.getByRole('button', { name: /register|sign up|create account/i })
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/valid email/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('disables submit button while registration request is in-flight', async () => {
    const user = userEvent.setup();
    let resolveRequest!: (value: Response) => void;
    fetchSpy.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveRequest = resolve;
      })
    );

    render(<RegisterPage onSuccess={mockOnSuccess} />);

    await user.type(screen.getByLabelText(/email/i), 'attendee@example.com');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');

    const submitButton = screen.getByRole('button', {
      name: /register|sign up|create account/i,
    });
    await user.click(submitButton);

    expect(submitButton).toBeDisabled();

    resolveRequest(
      new Response(
        JSON.stringify({
          token: 'jwt-token-123',
          user: { id: 'usr_1', email: 'attendee@example.com' },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await waitFor(() => expect(submitButton).toBeEnabled());
  });

  it('submits valid credentials to POST /api/auth/register and invokes onSuccess cleanly', async () => {
    const user = userEvent.setup();
    const authPayload = {
      token: 'jwt-token-123',
      user: { id: 'usr_1', email: 'attendee@example.com' },
    };

    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify(authPayload), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    render(<RegisterPage onSuccess={mockOnSuccess} />);

    await user.type(screen.getByLabelText(/email/i), 'attendee@example.com');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');
    await user.click(
      screen.getByRole('button', { name: /register|sign up|create account/i })
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/auth/register',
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
        message: 'Password does not meet security requirements.',
        stack: 'ValidationError: weak password\n    at AuthController.register (/app/src/auth.ts:42:11)',
      },
      expectedText: /password does not meet security requirements/i,
    },
    {
      status: 409,
      serverBody: {
        message: 'An account with this email already exists.',
        stack: 'ConflictError: duplicate key\n    at UserRepo.create (/app/src/repo.ts:88:9)',
      },
      expectedText: /account with this email already exists/i,
    },
  ])(
    'renders clean error banner for HTTP $status without leaking raw stack traces',
    async ({ status, serverBody, expectedText }) => {
      const user = userEvent.setup();
      fetchSpy.mockResolvedValue(
        new Response(JSON.stringify(serverBody), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      render(<RegisterPage onSuccess={mockOnSuccess} />);

      await user.type(screen.getByLabelText(/email/i), 'attendee@example.com');
      await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');
      await user.click(
        screen.getByRole('button', { name: /register|sign up|create account/i })
      );

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(expectedText);
      expect(alert.textContent).not.toMatch(/at\s+\w+\./i);
      expect(alert.textContent).not.toContain('/app/src/');
      expect(mockOnSuccess).not.toHaveBeenCalled();
    }
  );
});