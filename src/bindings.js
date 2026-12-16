// Equivalent closures for the two generated embind helpers. No eval needed.
function createNamedFunction(name, body) {
  return Object.defineProperty(function (...args) {
    return body.apply(this, args);
  }, 'name', {value:makeLegalFunctionName(name)});
}
function craftInvokerFunction(name, types, classType, invoke, fn) {
  const receiver = types[1] != null && classType != null;
  const parameters = types.slice(receiver ? 1 : 2);
  const dynamic = parameters.some(t=>t.destructorFunction === undefined);
  return createNamedFunction(name, function(...args) {
    if(args.length !== types.length-2) throwBindingError('Wrong argument count for '+name);
    if(receiver) args.unshift(this);
    const destructors = dynamic ? [] : null;
    const values = parameters.map((t,i)=>t.toWireType(destructors,args[i]));
    const value = invoke(fn,...values);
    if(dynamic) runDestructors(destructors);
    else parameters.forEach((t,i)=>t.destructorFunction?.(values[i]));
    if(types[0].name !== 'void')return types[0].fromWireType(value);
  });
}
