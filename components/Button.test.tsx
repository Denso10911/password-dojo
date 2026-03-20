import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from './Button';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getButton(name?: string) {
  return name ? screen.getByRole('button', { name }) : screen.getByRole('button');
}

// ---------------------------------------------------------------------------
// 1. 'use client' directive + React import – module renders in jsdom
// ---------------------------------------------------------------------------
describe("'use client' + React import", () => {
  it('renders successfully in jsdom environment', () => {
    render(<Button>Click me</Button>);
    expect(getButton()).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// 2. Default render
// ---------------------------------------------------------------------------
describe('default render', () => {
  it('renders children text', () => {
    render(<Button>Hello</Button>);
    expect(getButton()).toHaveTextContent('Hello');
  });

  it('defaults to type="button"', () => {
    render(<Button>Submit</Button>);
    expect(getButton()).toHaveAttribute('type', 'button');
  });

  it('defaults to primary variant classes', () => {
    render(<Button>Primary</Button>);
    expect(getButton()).toHaveClass('bg-blue-600', 'text-white');
  });

  it('defaults to md size classes', () => {
    render(<Button>Default size</Button>);
    expect(getButton()).toHaveClass('px-4', 'py-2', 'text-base');
  });
});

// ---------------------------------------------------------------------------
// 3. Variant classes
// ---------------------------------------------------------------------------
describe('variant classes', () => {
  it('applies primary classes', () => {
    render(<Button variant="primary">Primary</Button>);
    const btn = getButton();
    expect(btn).toHaveClass('bg-blue-600', 'text-white', 'hover:bg-blue-700', 'focus:ring-blue-500');
  });

  it('applies secondary classes', () => {
    render(<Button variant="secondary">Secondary</Button>);
    const btn = getButton();
    expect(btn).toHaveClass('bg-gray-200', 'text-gray-800', 'hover:bg-gray-300', 'focus:ring-gray-400');
  });

  it('applies danger classes', () => {
    render(<Button variant="danger">Danger</Button>);
    const btn = getButton();
    expect(btn).toHaveClass('bg-red-600', 'text-white', 'hover:bg-red-700', 'focus:ring-red-500');
  });
});

// ---------------------------------------------------------------------------
// 4. Size classes
// ---------------------------------------------------------------------------
describe('size classes', () => {
  it('applies sm size classes', () => {
    render(<Button size="sm">Small</Button>);
    expect(getButton()).toHaveClass('px-3', 'py-1.5', 'text-sm');
  });

  it('applies md size classes', () => {
    render(<Button size="md">Medium</Button>);
    expect(getButton()).toHaveClass('px-4', 'py-2', 'text-base');
  });

  it('applies lg size classes', () => {
    render(<Button size="lg">Large</Button>);
    expect(getButton()).toHaveClass('px-6', 'py-3', 'text-lg');
  });
});

// ---------------------------------------------------------------------------
// 5. disabled prop
// ---------------------------------------------------------------------------
describe('disabled prop', () => {
  it('disables the button when disabled=true', () => {
    render(<Button disabled>Disabled</Button>);
    expect(getButton()).toBeDisabled();
  });

  it('adds opacity-50 and cursor-not-allowed classes when disabled', () => {
    render(<Button disabled>Disabled</Button>);
    expect(getButton()).toHaveClass('opacity-50', 'cursor-not-allowed');
  });

  it('applies cursor-pointer when not disabled', () => {
    render(<Button>Active</Button>);
    expect(getButton()).toHaveClass('cursor-pointer');
  });
});

// ---------------------------------------------------------------------------
// 6. isLoading prop
// ---------------------------------------------------------------------------
describe('isLoading prop', () => {
  it('disables the button when isLoading=true', () => {
    render(<Button isLoading>Save</Button>);
    expect(getButton()).toBeDisabled();
  });

  it('sets aria-busy="true" when isLoading=true', () => {
    render(<Button isLoading>Save</Button>);
    expect(getButton()).toHaveAttribute('aria-busy', 'true');
  });

  it('shows spinner SVG with aria-hidden="true" when isLoading=true', () => {
    render(<Button isLoading>Save</Button>);
    const svg = document.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows sr-only Loading span when isLoading=true', () => {
    render(<Button isLoading>Save</Button>);
    const srSpan = document.querySelector('.sr-only');
    expect(srSpan).toBeInTheDocument();
    expect(srSpan).toHaveTextContent('Loading');
  });

  it('sets aria-busy="false" when isLoading=false', () => {
    render(<Button isLoading={false}>Save</Button>);
    expect(getButton()).toHaveAttribute('aria-busy', 'false');
  });

  it('does NOT show spinner when isLoading=false', () => {
    render(<Button isLoading={false}>Save</Button>);
    expect(document.querySelector('svg')).not.toBeInTheDocument();
  });

  it('does NOT show sr-only span when isLoading=false', () => {
    render(<Button isLoading={false}>Save</Button>);
    expect(document.querySelector('.sr-only')).not.toBeInTheDocument();
  });

  it('does NOT show sr-only span when isLoading is omitted', () => {
    render(<Button>Save</Button>);
    expect(document.querySelector('.sr-only')).not.toBeInTheDocument();
  });

  it('adds opacity-50 and cursor-not-allowed classes when isLoading=true', () => {
    render(<Button isLoading>Save</Button>);
    expect(getButton()).toHaveClass('opacity-50', 'cursor-not-allowed');
  });
});

// ---------------------------------------------------------------------------
// 7. {…rest} ordering – explicit props win over rest-spread
// ---------------------------------------------------------------------------
describe('{...rest} ordering – explicit props win', () => {
  it('isLoading=true disables button even when caller passes disabled={false} via rest', () => {
    // The component spreads {...rest} BEFORE explicit disabled={isDisabled}.
    // So the explicit disabled attribute must win.
    render(<Button isLoading disabled={false}>Save</Button>);
    expect(getButton()).toBeDisabled();
  });

  it('isLoading=true keeps aria-busy="true" even if caller tries to pass aria-busy="false" via rest', () => {
    // aria-busy is set explicitly after {...rest}, so it must not be overrideable.
    render(
      <Button isLoading {...({ 'aria-busy': false } as any)}>
        Save
      </Button>,
    );
    expect(getButton()).toHaveAttribute('aria-busy', 'true');
  });
});

// ---------------------------------------------------------------------------
// 8. onClick behaviour
// ---------------------------------------------------------------------------
describe('onClick behaviour', () => {
  it('calls onClick when the button is clicked and not disabled', () => {
    const handleClick = jest.fn();
    render(<Button onClick={handleClick}>Click</Button>);
    fireEvent.click(getButton());
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('does NOT call onClick when disabled=true', () => {
    const handleClick = jest.fn();
    render(<Button disabled onClick={handleClick}>Click</Button>);
    fireEvent.click(getButton());
    expect(handleClick).not.toHaveBeenCalled();
  });

  it('does NOT call onClick when isLoading=true', () => {
    const handleClick = jest.fn();
    render(<Button isLoading onClick={handleClick}>Click</Button>);
    fireEvent.click(getButton());
    expect(handleClick).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 9. type prop
// ---------------------------------------------------------------------------
describe('type prop', () => {
  it('defaults type to "button"', () => {
    render(<Button>Btn</Button>);
    expect(getButton()).toHaveAttribute('type', 'button');
  });

  it('accepts type="submit"', () => {
    render(<Button type="submit">Submit</Button>);
    expect(getButton()).toHaveAttribute('type', 'submit');
  });

  it('accepts type="reset"', () => {
    render(<Button type="reset">Reset</Button>);
    expect(getButton()).toHaveAttribute('type', 'reset');
  });
});

// ---------------------------------------------------------------------------
// 10. Custom className is appended
// ---------------------------------------------------------------------------
describe('custom className', () => {
  it('appends the custom className alongside base classes', () => {
    render(<Button className="my-custom-class">Styled</Button>);
    const btn = getButton();
    expect(btn).toHaveClass('my-custom-class');
    // Base classes still present
    expect(btn).toHaveClass('inline-flex', 'rounded-md');
  });
});

// ---------------------------------------------------------------------------
// 11. Rest props forwarding
// ---------------------------------------------------------------------------
describe('rest props forwarding', () => {
  it('forwards data-testid', () => {
    render(<Button data-testid="my-btn">Btn</Button>);
    expect(screen.getByTestId('my-btn')).toBeInTheDocument();
  });

  it('forwards aria-label', () => {
    render(<Button aria-label="Close dialog">X</Button>);
    expect(screen.getByRole('button', { name: 'Close dialog' })).toBeInTheDocument();
  });

  it('forwards id attribute', () => {
    render(<Button id="action-btn">Btn</Button>);
    expect(getButton()).toHaveAttribute('id', 'action-btn');
  });
});
