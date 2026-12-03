# Native plugin patches — Lopyra 1.0.84

No plugin patch is currently applied.

The pinned dependency is upstream capacitor-auth-manager@3.2.2 (annotated tag object 8cc0f49d27e48906fcd53cab5c9adaf4352ee947, commit 2ea4a99f1e0f16257068d5faa90de7ffb9f691a1). A native change is needed for correlation-aware ActivityResult records, separate native PluginCall resolve/reject events, and a bounded rotating file log. These changes must be implemented in an owned fork, preserved as a unified diff in this directory, and covered by Android instrumented tests.

The available GitHub connection can write to SalatTime/subs-tracker but cannot create/fork the upstream plugin repository. This directory therefore deliberately contains no fake diff and no install-time patch to node_modules. The dependency remains unchanged until a real fork exists and is tested. See ../docs/1.0.84-release-gates.md.
