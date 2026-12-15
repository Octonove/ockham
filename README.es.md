# Ockham

[English](README.md) · [Ver el ejemplo en Invokard](https://invokard.com/es/tools/ockham) · [Pruebas y resultados](README.md#the-benchmark)

**Si arreglas un cálculo en la ficha de producto, ¿qué pasa con el carrito?** Ockham busca otras líneas donde se repite el cálculo y avisa al agente mientras edita. También le enseña las funciones que ya comparten los archivos del proyecto para que pueda reutilizarlas.

**Nuevo en la versión 0.3.0.** Si cambias de tres a dos días el plazo de entrega, la revisión final puede avisarte de que el seguimiento del pedido sigue prometiendo tres. También reconoce seis tipos de operaciones que quizá ya resuelva una función compartida. En los [mismos casos de referencia](docs/checks-0.3.md), la detección pasó de 15/28 a 28/28. Los cuatro controles comparados dejaron pasar las 44 soluciones correctas. Estos ejemplos sirvieron para ajustar las reglas. Las peticiones de pruebas se miden aparte.

![Ejemplo de una corrección aplicada en dos archivos](docs/demo/points.svg)

El ejemplo reproduce dos sesiones grabadas en el [banco de pruebas](docs/demo). Las cifras del repositorio corresponden a esas pruebas concretas. El resultado en tu código dependerá del proyecto, el modelo y los ajustes.

## Instalar

Necesitas Node.js 20 o posterior. Elige el cliente que utilizas.

**Codex**

~~~sh
codex plugin marketplace add Octonove/ockham
codex plugin add ockham@ockham
~~~

Revisa los hooks en los ajustes de Codex o con `/hooks` y autoriza los que quieras usar. Una actualización puede requerir que vuelvas a revisarlos.

**Claude Code**

~~~sh
claude plugin marketplace add Octonove/ockham
claude plugin install ockham@ockham
~~~

## Probarlo sin abrir una sesión de IA

~~~sh
git clone https://github.com/Octonove/ockham.git
cd ockham
node bin/ockham.mjs doctor
node bin/ockham.mjs index .
node bin/ockham.mjs find "shared helper"
~~~

Con `doctor` ves los ajustes de esa terminal. La aprobación de los hooks se comprueba en el cliente. Con `index` puedes ver el contexto que recibiría el agente. Con `find` buscas funciones por palabras en la carpeta actual. Usa la ruta completa del script desde otro proyecto para analizarlo.

## Controlar qué se revisa

Desde la versión **0.2.0**, el índice de JavaScript y TypeScript deja fuera repositorios Git anidados, enlaces simbólicos, carpetas ocultas, dependencias, archivos de compilación habituales y copias como `backups/` o `_bak-20261012-precios/`. Abre el repositorio anidado por separado si quieres revisarlo. Los paquetes del mismo repositorio siguen visibles.

Puedes crear un archivo `.ockhamignore` en la raíz del proyecto.

~~~text
# Ignora cualquier carpeta con este nombre
generados/
# Solo en la raíz
/archivo/
src/pruebas-antiguas/precios.ts
~~~

Una ruta literal por línea. Se admiten las dos barras de separación, sin comodines ni negación. Usa un archivo normal UTF-8 de hasta 64 KiB. El filtro afecta al índice, los avisos al escribir y las copias temporales de esos archivos desde la siguiente lectura. El control de dependencias del paquete raíz es independiente.

Configura las variables en el entorno que inicia tu cliente y abre una sesión nueva.

| Si quieres… | Usa |
|---|---|
| Mantener la ayuda inicial y quitar la comprobación al terminar | `OCKHAM_CHECKS=off` |
| Revisar al final solo dependencias y copias sin corregir | `OCKHAM_CHECKS=deps,copy` |
| Silenciar avisos mientras escribes | `OCKHAM_NOTES=off` |
| Desactivar el índice en los hooks | `OCKHAM_INDEX=off` |
| Quitar la petición de añadir pruebas | `OCKHAM_TESTS=off` |
| Recibir las indicaciones en español | `OCKHAM_LANG=es` |

Los avisos son pistas. Dos funciones con el mismo nombre pueden hacer cosas distintas. Ockham puede pedir una revisión final una vez. Los cambios hechos desde la consola pueden quedar fuera de los avisos. Revisa el resultado de tus pruebas antes de dar el trabajo por bueno.

El índice y el registro se guardan en la caché local. Durante la revisión se guardan también fragmentos de la petición y copias previas de los archivos afectados. El cierre normal limpia las copias temporales. Si se interrumpe una sesión pueden permanecer hasta una limpieza posterior. Puedes elegir la carpeta con `OCKHAM_CACHE_DIR`.

[Licencia MIT](LICENSE) · [Código y mediciones](README.md)
