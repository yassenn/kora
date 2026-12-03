// Legacy entry point: older screens expect the button to carry its own vertical margin.
// New screens import { Button } from './ui' (no outer margin; layout decides spacing).
import React from 'react';
import UIButton from './ui/Button';

const Button = ({ style, ...props }) => <UIButton {...props} style={[{ marginVertical: 8 }, style]} />;

export default Button;
