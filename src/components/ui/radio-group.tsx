import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';

function RadioGroup<Value>(props: RadioGroupPrimitive.Props<Value>) {
  return <RadioGroupPrimitive data-slot="radio-group" {...props} />;
}

function RadioGroupItem<Value>(props: RadioPrimitive.Root.Props<Value>) {
  return <RadioPrimitive.Root data-slot="radio-group-item" {...props} />;
}

export { RadioGroup, RadioGroupItem };
