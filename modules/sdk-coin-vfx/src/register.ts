import { BitGoBase } from '@bitgo/sdk-core';
import { Vfx } from './vfx';

export const register = (sdk: BitGoBase): void => {
  sdk.register('vfx', Vfx.createInstance);
  sdk.register('tvfx', Vfx.createInstance);
};
