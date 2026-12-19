import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MiniDemo from './components/MiniDemo';

describe('MiniDemo', () => {
  it('shows a complete example answer when motion is off', () => {
    // jsdom has no matchMedia, which the demo treats like reduced motion.
    const { container } = render(<MiniDemo />);
    expect(container.querySelector('.mini-q')).toHaveTextContent('Cheapest packaging products');
    expect(container.querySelectorAll('.mini-a li')).toHaveLength(3);
    expect(container.querySelector('.mini-a')).toHaveTextContent('Compostable Mailer Bag');
    expect(container.querySelector('.mini-demo')).toHaveAttribute('aria-hidden', 'true');
  });
});
