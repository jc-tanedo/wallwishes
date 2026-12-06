const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '..');
const sharedLibRoot = path.resolve(workspaceRoot, 'src', 'lib');
const mobileNodeModules = path.resolve(projectRoot, 'node_modules');
const rootNodeModules = path.resolve(workspaceRoot, 'node_modules');

const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const config = getDefaultConfig(projectRoot);

// Watch only ../src/lib from the parent repo (not root node_modules or .next).
config.watchFolders = [sharedLibRoot];
config.resolver.nodeModulesPaths = [mobileNodeModules];

const existingBlockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : config.resolver.blockList
    ? [config.resolver.blockList]
    : [];
config.resolver.blockList = [
  ...existingBlockList,
  new RegExp(`^${escapeRegExp(rootNodeModules)}[/\\\\].*`),
];

// Keep normal hierarchical lookup inside mobile/ (for nested node_modules like
// expo-router/node_modules/@expo/metro-runtime), while forcing bare imports
// originating in ../src/lib to resolve strictly from mobile/node_modules.
const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromSharedLib =
    typeof context.originModulePath === 'string' &&
    (context.originModulePath === sharedLibRoot ||
      context.originModulePath.startsWith(sharedLibRoot + path.sep));
  const isBareSpecifier =
    !moduleName.startsWith('.') &&
    !moduleName.startsWith('/') &&
    !moduleName.startsWith('@/') &&
    !moduleName.startsWith('@wallwishes/');
  const nextContext =
    fromSharedLib && isBareSpecifier
      ? { ...context, disableHierarchicalLookup: true }
      : context;
  return upstreamResolveRequest
    ? upstreamResolveRequest(nextContext, moduleName, platform)
    : nextContext.resolveRequest(nextContext, moduleName, platform);
};

module.exports = config;
