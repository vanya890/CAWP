import { render } from '@testing-library/react';
import React from 'react';
import App from '../App';
import { expect, test } from 'vitest';

test('renders main menu or game', () => {
  const { getByText } = render(<App />);
  expect(document.body.textContent).toContain('QSP.AI');
});
