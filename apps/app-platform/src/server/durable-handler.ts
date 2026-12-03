import ts from "typescript";
import type { DurableTrace, DurableTraceStep } from "../node-editors/runtime/trace-data.ts";

const sdkImport = "@aws/durable-execution-sdk-js";
const maxDurableSteps = 80;
const maxDepth = 80;
const durationUnits = ["days", "hours", "minutes", "seconds"];

export function durableSdkNames(source: ts.SourceFile) {
  const wrappers = new Set<string>();
  const contextTypes = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)
        || statement.moduleSpecifier.text !== sdkImport) continue;
    const importClause = statement.importClause;
    const imports = importClause?.namedBindings;
    if (!imports) continue;
    if (ts.isNamespaceImport(imports)) {
      if (!importClause.isTypeOnly) wrappers.add(`${imports.name.text}.withDurableExecution`);
      contextTypes.add(`${imports.name.text}.DurableContext`);
      continue;
    }
    for (const item of imports.elements) {
      const original = item.propertyName?.text ?? item.name.text;
      if (original === "withDurableExecution" && !importClause.isTypeOnly && !item.isTypeOnly) wrappers.add(item.name.text);
      if (original === "DurableContext") contextTypes.add(item.name.text);
    }
  }
  return { wrappers, contextTypes };
}

export function durableOperation(expression: ts.Expression, isContext: (node: ts.Expression) => boolean): string | undefined {
  if (ts.isPropertyAccessExpression(expression) && isContext(expression.expression)) return expression.name.text;
  if (ts.isElementAccessExpression(expression) && isContext(expression.expression)) {
    return ts.isStringLiteral(expression.argumentExpression) ? expression.argumentExpression.text : "dynamic operation";
  }
}

export function durableOperationName(call: ts.CallExpression): string | undefined {
  const name = call.arguments[0];
  return name && ts.isStringLiteralLike(name) ? name.text.trim().slice(0, 96) || undefined : undefined;
}

function durationDescription(value: ts.Expression | undefined): string | undefined {
  if (!value || !ts.isObjectLiteralExpression(value) || !value.properties.length) return;
  const parts: string[] = [];
  for (const property of value.properties) {
    if (!ts.isPropertyAssignment(property) || !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
      || !durationUnits.includes(property.name.text) || !ts.isNumericLiteral(property.initializer)) return;
    const count = Number(property.initializer.text);
    const unit = property.name.text;
    parts.push(`${count} ${count === 1 ? unit.slice(0, -1) : unit}`);
  }
  return parts.join(", ");
}

function unwrap(value: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(value) || ts.isAsExpression(value) || ts.isNonNullExpression(value)) value = value.expression;
  return value;
}

function straightLineCalls(body: ts.ConciseBody): Set<ts.CallExpression> {
  const calls = new Set<ts.CallExpression>();
  function wrappedCall(value: ts.Expression, canReturnPromise = false) {
    const expression = unwrap(value);
    const call = ts.isAwaitExpression(expression) ? unwrap(expression.expression) : canReturnPromise ? expression : undefined;
    if (call && ts.isCallExpression(call)) calls.add(call);
  }
  if (!ts.isBlock(body)) {
    wrappedCall(body, true);
    return calls;
  }
  for (const statement of body.statements) {
    if (ts.isExpressionStatement(statement)) wrappedCall(statement.expression);
    else if (ts.isVariableStatement(statement)) {
      for (const { initializer } of statement.declarationList.declarations) if (initializer) wrappedCall(initializer);
    } else if (ts.isReturnStatement(statement) || ts.isThrowStatement(statement)) {
      if (ts.isReturnStatement(statement) && statement.expression) wrappedCall(statement.expression, true);
      break;
    }
  }
  return calls;
}

export function describeDurableWorkflow(source: ts.SourceFile, body: ts.ConciseBody, isContext: (node: ts.Expression) => boolean,
  wrapped: boolean): DurableTrace {
  const topLevel = straightLineCalls(body);
  const steps: DurableTraceStep[] = [];
  const links: DurableTrace["links"] = [];
  let previous = "durable-entry";
  let partial = !wrapped;
  let limited = false;

  function append(kind: DurableTraceStep["kind"], label: string, node: ts.Node, detail?: string): string {
    const id = kind === "entry" ? "durable-entry" : `durable-${steps.length}`;
    const location = source.getLineAndCharacterOfPosition(node.getStart(source));
    steps.push({ id, kind, label, detail, location: { line: location.line + 1, column: location.character + 1 } });
    return id;
  }
  append("entry", "Durable handler", body);

  function visit(node: ts.Node, depth = 0) {
    if (steps.length >= maxDurableSteps || depth >= maxDepth) {
      limited = true;
      return;
    }
    if (ts.isCallExpression(node)) {
      const operation = durableOperation(node.expression, isContext);
      if (operation === "step" || operation === "wait") {
        const named = durableOperationName(node);
        const label = named ?? (operation === "step" ? "Checkpoint step" : "Wait");
        const duration = operation === "wait" ? durationDescription(node.arguments[named !== undefined ? 1 : 0]) : undefined;
        const detail = duration ?? (operation === "wait" ? "Duration not resolved" : "Checkpointed result");
        if (topLevel.has(node)) {
          const id = append(operation, label, node, detail);
          links.push({ from: previous, to: id, label: "Next identified operation" });
          previous = id;
          if (operation === "wait" && !duration) partial = true;
        } else {
          partial = true;
          append("unresolved", label, node, "Execution order could not be determined");
        }
      } else if (operation) {
        partial = true;
        append("unresolved", operation, node, "Unsupported durable operation");
      } else if (node.arguments.some(isContext)) {
        partial = true;
        append("unresolved", "Indirect durable call", node, "The context is passed to another callable");
      }
    } else if (ts.isVariableDeclaration(node) && node.initializer && isContext(node.initializer)) {
      partial = true;
      append("unresolved", "Indirect context reference", node, "Context aliases are not resolved");
    }
    node.forEachChild(child => visit(child, depth + 1));
  }
  visit(body);
  const hasOperations = steps.length > 1;
  const status = hasOperations && (partial || limited) ? "partial" : hasOperations ? "resolved" : "unavailable";
  return {
    status, steps: hasOperations ? steps : [], links,
    message: limited ? "The durable trace reached its display limit."
      : !hasOperations ? "No durable steps or waits were identified in the selected handler."
      : !wrapped ? "The handler declares a DurableContext, but its AWS wrapper is not visible in this file."
      : partial ? "Only directly awaited or returned steps and waits have an inferred order. Other paths or durations may be unresolved."
      : undefined,
  };
}
