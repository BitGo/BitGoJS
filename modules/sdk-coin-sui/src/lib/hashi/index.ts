export { hbtcRedeemAddressToWitnessProgram, getHbtcDepositAddress, witnessProgramToHbtcRedeemAddress } from './bitcoin';
export type { HashiDepositKeyFields, HashiIdentityFields, HashiObjectFields, WitnessProgram } from './bitcoin';
export {
  getHashiConfig,
  getHashiMainnetConfig,
  getHashiMainnetOriginalPackageId,
  getHashiTestnetConfig,
  getHashiTestnetOriginalPackageId,
} from './config';
export type { HashiConfig, HashiSharedObjectRef } from './config';
