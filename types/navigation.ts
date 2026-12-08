//Le explica a TypeScript que se está definiendo un tipo llamado TechnicianTabParamList
//Que es un objeto que contiene tres propiedades:
//Interventions, Sites y Profile.
//Cada una de estas propiedades tiene un valor de tipo undefined
//Lo que significa que no se espera que tengan ningún valor asignado. 
//Este tipo se utiliza para definir los parámetros de navegación en una aplicación de React Native con TypeScript
//Específicamente para una pestaña de técnico.

//Es probable que se modifique para crear subpantallas en cada sección
export type TechnicianTabParamList = {
  Interventions: undefined;
  Sites: undefined;
  Profile: undefined;
};