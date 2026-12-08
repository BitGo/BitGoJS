/**
 * @prettier
 */
import * as _ from 'lodash';
import { Environments, V1Network } from './bitgo';

// re-export from here for backwards compatibility reasons
export { Environments };

let bitcoinNetwork: V1Network;

/**
 * Set the global Bitcoin network. Used for v1 only.
 *
 * @deprecated
 */
export function setNetwork(network: V1Network): void {
  if (network === 'bitcoin') {
    bitcoinNetwork = 'bitcoin';
  } else {
    // test network
    bitcoinNetwork = 'testnet';
  }
}

/**
 * Get the global Bitcoin network. Used for v1 only.
 *
 * @deprecated
 */
export function getNetwork(): V1Network {
  return bitcoinNetwork;
}

/**
 * Validate the opt-in cooperative-yielding boundary for password-rotation loops.
 * Accepts `undefined` (existing behavior preserved exactly) or a positive safe integer.
 *
 * @param value the caller-supplied `yieldEvery` option
 * @throws Error when the value is defined but not a positive safe integer
 */
export function validateYieldEvery(value: number | undefined): void {
  if (value === undefined) {
    return;
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error('yieldEvery must be a positive safe integer');
  }
}

type YieldMessageChannel = {
  port1: { onmessage: ((event: { data: unknown }) => void) | null; close(): void };
  port2: { postMessage(data: unknown): void };
};

/**
 * Cooperative-yield primitive for the password-rotation loops: resolves on a fresh
 * macrotask so the host event loop can process I/O, worker messages, or repaints
 * between bounded stretches of keychain work.
 *
 * Runtimes pick the correct macrotask source:
 * - Node (process.versions.node): plain `setTimeout(resolve, 0)`. Node never clamps
 *   chained timers, and although modern Node exposes a global `MessageChannel`, its
 *   same-thread ports deliver messages before timers (microtask-like), which would
 *   starve the loop of I/O between records.
 * - Browsers and dedicated workers: `MessageChannel.postMessage`. Chained
 *   `setTimeout(resolve, 0)` calls are clamped to at least 4ms after five nesting
 *   levels and throttled to roughly one firing per second in hidden tabs — enough
 *   to stretch a `yieldEvery`-chunked rotation over thousands of records from
 *   seconds to minutes or hours. Port messages are real macrotasks there and are
 *   never timer-throttled.
 *
 * Bundler `process` shims (browser/worker builds) leave `process.versions.node`
 * undefined, so they correctly take the MessageChannel path.
 */
export function yieldToEventLoop(): Promise<void> {
  const isNodeRuntime = typeof process !== 'undefined' && process.versions?.node !== undefined;
  const MessageChannelCtor = isNodeRuntime
    ? undefined
    : (globalThis as { MessageChannel?: new () => YieldMessageChannel }).MessageChannel;
  if (!MessageChannelCtor) {
    return new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return new Promise<void>((resolve) => {
    const channel = new MessageChannelCtor();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });
}

/**
 * Helper function to validate the input parameters to an SDK method.
 * Only validates for strings - if parameter is different, check that manually
 *
 * @deprecated
 * @param params dictionary of parameter key-value pairs
 * @param expectedParams list of expected string parameters
 * @param optionalParams list of optional string parameters
 * @param optionalCallback if callback provided, must be a function
 * @returns true if validated, throws with reason otherwise
 */
export function validateParams(
  // eslint-disable-next-line @typescript-eslint/ban-types
  params: object,
  expectedParams: string[],
  optionalParams: string[] = [],
  optionalCallback?: <R>(err: Error, res: R) => void
): boolean {
  if (!_.isObject(params)) {
    throw new Error('Must pass in parameters dictionary');
  }

  expectedParams = expectedParams || [];

  expectedParams.forEach(function (expectedParam) {
    if (!params[expectedParam]) {
      throw new Error('Missing parameter: ' + expectedParam);
    }
    if (!_.isString(params[expectedParam])) {
      throw new Error('Expecting parameter string: ' + expectedParam + ' but found ' + typeof params[expectedParam]);
    }
  });

  optionalParams.forEach(function (optionalParam) {
    if (params[optionalParam] && !_.isString(params[optionalParam])) {
      throw new Error('Expecting parameter string: ' + optionalParam + ' but found ' + typeof params[optionalParam]);
    }
  });

  if (optionalCallback && !_.isFunction(optionalCallback)) {
    throw new Error('illegal callback argument');
  }

  return true;
}
