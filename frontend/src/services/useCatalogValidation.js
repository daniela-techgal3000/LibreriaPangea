import { useState } from 'react';
import { duplicateErrors, validateCatalog } from '../../../catalogValidation.mjs';

export function validateForm(kind, input, form, rows, editingId) {
  const { data, errors: fields } = validateCatalog(kind, input, editingId !== null);
  if (kind === 'book') {
    // Browsers expose incomplete number input as an empty string.
    if (form.elements.price.validity.badInput) fields.price = 'Ingrese un precio válido.';
    if (form.elements.publicationYear.validity.badInput) fields.publicationYear = 'Ingrese un año válido.';
  }
  if (!Object.keys(fields).length) Object.assign(fields, duplicateErrors(kind, data, rows, editingId));
  return { data, fields };
}

export default function useCatalogValidation(kind, rows, editingId) {
  const [errors, setErrors] = useState({});

  function validate(input, form) {
    const { data, fields } = validateForm(kind, input, form, rows, editingId);
    setErrors(fields);
    return Object.keys(fields).length ? null : data;
  }

  function field(name) {
    return {
      id: name, name,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? name + '-error' : undefined,
      onInput: () => {
        if (errors[name]) setErrors(previous => ({ ...previous, [name]: undefined }));
      },
    };
  }

  return { errors, field, validate, setErrors };
}
