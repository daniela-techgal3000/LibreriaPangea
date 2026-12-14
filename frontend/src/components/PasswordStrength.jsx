
import { getPasswordStrength } from '../utils/passwordValidator';

const PasswordStrength = ({ password }) => {
  if (!password) return null;

  const strength = getPasswordStrength(password);

  const levels = {
    'débil': {
      width: '33.33%',
      color: 'bg-red-500',
      textColor: 'text-red-600',
    },
    'intermedia': {
      width: '66.66%',
      color: 'bg-yellow-500',
      textColor: 'text-yellow-600',
    },
    'fuerte': {
      width: '100%',
      color: 'bg-green-500',
      textColor: 'text-green-600',
    },
  };

  const level = levels[strength];

  return (
    <div className="mt-2">
      <div className="h-2 w-full rounded-full bg-gray-200">
        <div
          className={`h-2 rounded-full transition-all duration-300 ${level.color}`}
          style={{ width: level.width }}
        />
      </div>

      <p className={`mt-1 text-sm font-medium ${level.textColor}`}>
        Contraseña {strength}
      </p>
    </div>
  );
};

export default PasswordStrength;
